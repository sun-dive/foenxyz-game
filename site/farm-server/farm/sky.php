<?php
// © 2026 sun-dive. Business Source License 1.1 - see LICENSE.
// The farm's sky: the night over the farm as it stands at the nearest midnight on the farm's clock, seen from the
// farm's latitude and longitude, so the page turns the stars to it, with the Moon where it is, lit from where the Sun
// is. Paul Schlyter's method ("Computing planetary positions", stjarnhimlen.se), as the Black Sun ephemeris ports it:
// the day number, the Sun, the Moon with its twelve largest perturbations in longitude, five in latitude and two in
// distance, the sidereal time, the Moon's phase, and the precession to 2000.0, where the page's stars are.
declare(strict_types=1);

const SKY_LAT = 23.7;  // degrees north
const SKY_LON = 121.0; // degrees east
const SKY_ZONE = 8;    // the farm's clock, hours ahead of UTC

/** An angle to between 0 and 360 degrees. */
function sky_rev(float $a): float
{
  $a -= floor($a / 360) * 360;
  return $a < 0 ? $a + 360 : $a;
}
function sky_sin(float $deg): float { return sin(deg2rad($deg)); }
function sky_cos(float $deg): float { return cos(deg2rad($deg)); }

/** The day number of a UT time ("Y-m-d H:i:s"): days from 2000 Jan 0.0. */
function sky_day(string $datetime): float
{
  [$date, $time] = explode(' ', $datetime) + [1 => '0:0:0'];
  [$y, $m, $dd] = array_map('intval', explode('-', $date));
  [$h, $i, $s] = array_map('intval', explode(':', $time)) + [0, 0, 0];
  return 367 * $y - intdiv(7 * ($y + intdiv($m + 9, 12)), 4) + intdiv(275 * $m, 9) + $dd - 730530 + $h / 24 + $i / 1440 + $s / 86400;
}

/** The eccentric anomaly (degrees) from the mean anomaly and the eccentricity, by Kepler's equation. */
function sky_kepler(float $M, float $e): float
{
  $E1 = $M + $e * (180 / M_PI) * sky_sin($M) * (1 + $e * sky_cos($M));
  for ($E0 = $E1 + 1, $k = 0; abs($E1 - $E0) > 0.000001 && $k < 50; $k++) {
    $E0 = $E1;
    $E1 = $E0 - ($E0 - (180 / M_PI) * $e * sky_sin($E0) - $M) / (1 - $e * sky_cos($E0));
  }
  return $E1;
}

/** The Sun on day $d: its ecliptic longitude, mean longitude and mean anomaly (degrees), and distance (AU), of the date. */
function sky_sun(float $d): array
{
  $w = 282.9404 + 4.70935E-5 * $d;
  $e = 0.016709 - 1.151E-9 * $d;
  $M = sky_rev(356.0470 + 0.9856002585 * $d);
  $E = sky_kepler($M, $e);
  $x = sky_cos($E) - $e;
  $y = sky_sin($E) * sqrt(1 - $e * $e);
  return ['lon' => sky_rev(rad2deg(atan2($y, $x)) + $w), 'L' => sky_rev($w + $M), 'M' => $M, 'r' => sqrt($x * $x + $y * $y)];
}

// The planets' orbital elements: N, i, w, a, e and M on day 0, each followed by its change per day
const SKY_PLANETS = [
  'Mercury' => [48.3313, 3.24587E-5, 7.0047, 5.00E-8, 29.1241, 1.01444E-5, 0.387098, 0, 0.205635, 5.59E-10, 168.6562, 4.0923344368],
  'Venus' => [76.6799, 2.46590E-5, 3.3946, 2.75E-8, 54.8910, 1.38374E-5, 0.723330, 0, 0.006773, -1.302E-9, 48.0052, 1.6021302244],
  'Mars' => [49.5574, 2.11081E-5, 1.8497, -1.78E-8, 286.5016, 2.92961E-5, 1.523688, 0, 0.093405, 2.516E-9, 18.6021, 0.5240207766],
  'Jupiter' => [100.4542, 2.76854E-5, 1.3030, -1.557E-7, 273.8777, 1.64505E-5, 5.20256, 0, 0.048498, 4.469E-9, 19.8950, 0.0830853001],
  'Saturn' => [113.6634, 2.38980E-5, 2.4886, -1.081E-7, 339.3939, 2.97661E-5, 9.55475, 0, 0.055546, -9.499E-9, 316.9670, 0.0334442282],
  'Uranus' => [74.0005, 1.3978E-5, 0.7733, 1.9E-8, 96.6612, 3.0565E-5, 19.18171, -1.55E-8, 0.047318, 7.45E-9, 142.5905, 0.011725806],
  'Neptune' => [131.7806, 3.0173E-5, 1.7700, -2.55E-7, 272.8461, -6.027E-6, 30.05826, 3.313E-8, 0.008606, 2.15E-9, 260.2471, 0.005995147],
];

/**
 * The planets on day $d, seen from the Earth: each its geocentric ecliptic longitude and latitude (degrees), of the
 * date, its distances from the Sun (r) and from the Earth (R) in AU, its brightness (magnitude), and its heliocentric
 * longitude and latitude (hlon, hlat), by Schlyter's formulas: Jupiter's and Saturn's pulls on each other and on Uranus
 * added, and Saturn's rings.
 */
function sky_planets(float $d, array $sun): array
{
  $at = [];
  foreach (SKY_PLANETS as $name => $el) {
    [$N, $i, $w, $a, $e, $M] = [sky_rev($el[0] + $el[1] * $d), $el[2] + $el[3] * $d, sky_rev($el[4] + $el[5] * $d), $el[6] + $el[7] * $d,
      $el[8] + $el[9] * $d, sky_rev($el[10] + $el[11] * $d)];
    $E = sky_kepler($M, $e);
    $x = $a * (sky_cos($E) - $e);
    $y = $a * sqrt(1 - $e * $e) * sky_sin($E);
    $r = sqrt($x * $x + $y * $y);
    $v = rad2deg(atan2($y, $x));
    $xh = $r * (sky_cos($N) * sky_cos($v + $w) - sky_sin($N) * sky_sin($v + $w) * sky_cos($i));
    $yh = $r * (sky_sin($N) * sky_cos($v + $w) + sky_cos($N) * sky_sin($v + $w) * sky_cos($i));
    $zh = $r * sky_sin($v + $w) * sky_sin($i);
    $at[$name] = ['lon' => rad2deg(atan2($yh, $xh)), 'lat' => rad2deg(atan2($zh, sqrt($xh * $xh + $yh * $yh))), 'r' => $r, 'M' => $M];
  }
  [$Mj, $Ms, $Mu] = [$at['Jupiter']['M'], $at['Saturn']['M'], $at['Uranus']['M']];
  $at['Jupiter']['lon'] += -0.332 * sky_sin(2 * $Mj - 5 * $Ms - 67.6) - 0.056 * sky_sin(2 * $Mj - 2 * $Ms + 21) + 0.042 * sky_sin(3 * $Mj - 5 * $Ms + 21)
    - 0.036 * sky_sin($Mj - 2 * $Ms) + 0.022 * sky_cos($Mj - $Ms) + 0.023 * sky_sin(2 * $Mj - 3 * $Ms + 52) - 0.016 * sky_sin($Mj - 5 * $Ms - 69);
  $at['Saturn']['lon'] += 0.812 * sky_sin(2 * $Mj - 5 * $Ms - 67.6) - 0.229 * sky_cos(2 * $Mj - 4 * $Ms - 2) + 0.119 * sky_sin($Mj - 2 * $Ms - 3)
    + 0.046 * sky_sin(2 * $Mj - 6 * $Ms - 69) + 0.014 * sky_sin($Mj - 3 * $Ms + 32);
  $at['Saturn']['lat'] += -0.020 * sky_cos(2 * $Mj - 4 * $Ms - 2) + 0.018 * sky_sin(2 * $Mj - 6 * $Ms - 49);
  $at['Uranus']['lon'] += 0.040 * sky_sin($Ms - 2 * $Mu + 6) + 0.035 * sky_sin($Ms - 3 * $Mu + 33) - 0.015 * sky_sin($Mj - $Mu + 20);
  // seen from the Earth: the Sun's place added to each
  $xs = $sun['r'] * sky_cos($sun['lon']);
  $ys = $sun['r'] * sky_sin($sun['lon']);
  $out = [];
  foreach ($at as $name => $p) {
    $xg = $p['r'] * sky_cos($p['lon']) * sky_cos($p['lat']) + $xs;
    $yg = $p['r'] * sky_sin($p['lon']) * sky_cos($p['lat']) + $ys;
    $zg = $p['r'] * sky_sin($p['lat']);
    $R = sqrt($xg * $xg + $yg * $yg + $zg * $zg);
    $lon = sky_rev(rad2deg(atan2($yg, $xg)));
    $lat = rad2deg(atan2($zg, sqrt($xg * $xg + $yg * $yg)));
    $FV = rad2deg(acos(max(-1, min(1, ($p['r'] ** 2 + $R * $R - $sun['r'] ** 2) / (2 * $p['r'] * $R)))));
    $b = 5 * log10($p['r'] * $R);
    $mag = match ($name) {
      'Mercury' => -0.36 + $b + 0.027 * $FV + 2.2E-13 * $FV ** 6,
      'Venus' => -4.34 + $b + 0.013 * $FV + 4.2E-7 * $FV ** 3,
      'Mars' => -1.51 + $b + 0.016 * $FV,
      'Jupiter' => -9.25 + $b + 0.014 * $FV,
      'Saturn' => -9.0 + $b + 0.044 * $FV + (function () use ($lon, $lat, $d) {
        // the rings' tilt to us, B: open, they brighten it
        $B = asin(sky_sin($lat) * sky_cos(28.06) - sky_cos($lat) * sky_sin(28.06) * sky_sin($lon - (169.51 + 3.82E-5 * $d)));
        return -2.6 * sin(abs($B)) + 1.2 * sin($B) ** 2;
      })(),
      'Uranus' => -7.15 + $b + 0.001 * $FV,
      'Neptune' => -6.90 + $b + 0.001 * $FV,
    };
    $out[$name] = ['lon' => $lon, 'lat' => $lat, 'r' => $p['r'], 'R' => $R, 'mag' => $mag, 'hlon' => sky_rev($p['lon']), 'hlat' => $p['lat']];
  }
  return $out;
}

/** The Moon on day $d: its ecliptic longitude and latitude (degrees) and distance (Earth radii), of the date. */
function sky_moon(float $d, array $sun): array
{
  $N = sky_rev(125.1228 - 0.0529538083 * $d);
  $i = 5.1454;
  $w = sky_rev(318.0634 + 0.1643573223 * $d);
  $a = 60.2666;
  $e = 0.054900;
  $M = sky_rev(115.3654 + 13.0649929509 * $d);
  $E = sky_kepler($M, $e);
  $x = $a * (sky_cos($E) - $e);
  $y = $a * sqrt(1 - $e * $e) * sky_sin($E);
  $r = sqrt($x * $x + $y * $y);
  $v = rad2deg(atan2($y, $x));
  $xe = $r * (sky_cos($N) * sky_cos($v + $w) - sky_sin($N) * sky_sin($v + $w) * sky_cos($i));
  $ye = $r * (sky_sin($N) * sky_cos($v + $w) + sky_cos($N) * sky_sin($v + $w) * sky_cos($i));
  $ze = $r * sky_sin($v + $w) * sky_sin($i);
  $lon = rad2deg(atan2($ye, $xe));
  $lat = rad2deg(atan2($ze, sqrt($xe * $xe + $ye * $ye)));
  // the Sun pulls it off its ellipse: the largest perturbations, from the mean longitudes and anomalies
  $Ms = $sun['M'];
  $Ls = $sun['L'];
  $Mm = $M;
  $Lm = sky_rev($N + $w + $M);
  $D = sky_rev($Lm - $Ls);
  $F = sky_rev($Lm - $N);
  $lon += -1.274 * sky_sin($Mm - 2 * $D)      // the evection
    + 0.658 * sky_sin(2 * $D)                 // the variation
    - 0.186 * sky_sin($Ms)                    // the yearly equation
    - 0.059 * sky_sin(2 * $Mm - 2 * $D)
    - 0.057 * sky_sin($Mm - 2 * $D + $Ms)
    + 0.053 * sky_sin($Mm + 2 * $D)
    + 0.046 * sky_sin(2 * $D - $Ms)
    + 0.041 * sky_sin($Mm - $Ms)
    - 0.035 * sky_sin($D)                     // the parallactic equation
    - 0.031 * sky_sin($Mm + $Ms)
    - 0.015 * sky_sin(2 * $F - 2 * $D)
    + 0.011 * sky_sin($Mm - 4 * $D);
  $lat += -0.173 * sky_sin($F - 2 * $D)
    - 0.055 * sky_sin($Mm - $F - 2 * $D)
    - 0.046 * sky_sin($Mm + $F - 2 * $D)
    + 0.033 * sky_sin($F + 2 * $D)
    + 0.017 * sky_sin(2 * $Mm + $F);
  $r += -0.58 * sky_cos($Mm - 2 * $D) - 0.46 * sky_cos(2 * $D);
  return ['lon' => sky_rev($lon), 'lat' => $lat, 'r' => $r];
}

/** Ecliptic longitude and latitude to right ascension and declination (degrees), at an obliquity of the ecliptic. */
function sky_equatorial(float $lon, float $lat, float $obl): array
{
  $x = sky_cos($lon) * sky_cos($lat);
  $y = sky_sin($lon) * sky_cos($lat);
  $z = sky_sin($lat);
  $ye = $y * sky_cos($obl) - $z * sky_sin($obl);
  $ze = $y * sky_sin($obl) + $z * sky_cos($obl);
  return [sky_rev(rad2deg(atan2($ye, $x))), rad2deg(atan2($ze, sqrt($x * $x + $ye * $ye)))];
}

/**
 * The farm's sky at the midnight nearest $now on the farm's clock: that midnight (unix time); the farm's latitude; the
 * sidereal time there then (degrees: the right ascension due south); where the Sun and the Moon are (right ascension
 * and declination at 2000.0, as the stars are); and the Moon's phase, the part of its face lit.
 */
function farm_sky(int $now): array
{
  $at = intdiv($now + SKY_ZONE * 3600 + 43200, 86400) * 86400 - SKY_ZONE * 3600;
  $d = sky_day(gmdate('Y-m-d H:i:s', $at));
  $sun = sky_sun($d);
  $moon = sky_moon($d, $sun);
  // the sidereal time at Greenwich at 0h UT is the Sun's mean longitude and 180 degrees; each hour of UT turns it 15
  $lst = sky_rev($sun['L'] + 180 + ($at % 86400) / 3600 * 15 + SKY_LON);
  $to2000 = 3.82394E-5 * (365.2422 * (2000.0 - 2000.0) - $d); // the precession to 2000.0, in ecliptic longitude
  [$sra, $sdec] = sky_equatorial($sun['lon'] + $to2000, 0, 23.4393);
  [$mra, $mdec] = sky_equatorial($moon['lon'] + $to2000, $moon['lat'], 23.4393);
  $elong = rad2deg(acos(sky_cos($sun['lon'] - $moon['lon']) * sky_cos($moon['lat'])));
  $planets = [];
  foreach (sky_planets($d, $sun) as $name => $p) {
    [$ra, $dec] = sky_equatorial($p['lon'] + $to2000, $p['lat'], 23.4393);
    $planets[] = ['name' => $name, 'ra' => round($ra, 3), 'dec' => round($dec, 3), 'mag' => round($p['mag'], 2)];
  }
  return ['at' => $at, 'lat' => SKY_LAT, 'lst' => round($lst, 3),
    'sun' => ['ra' => round($sra, 3), 'dec' => round($sdec, 3)],
    'moon' => ['ra' => round($mra, 3), 'dec' => round($mdec, 3), 'phase' => round((1 + sky_cos(180 - $elong)) / 2, 3)],
    'planets' => $planets];
}
