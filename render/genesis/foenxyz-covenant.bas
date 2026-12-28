REM foenxyz: the egg and phoenix covenant, in Bitcoin BASIC 1.5 beta. One script with a phase field: 1 an egg, 2 a
REM phoenix. Anyone may replicate an egg by paying its owner's fee and its holder's reward; its holder hatches it into a
REM phoenix whose traits its block decides; the phoenix grows through 21 stages, then bursts into the next
REM generation's egg. Three slots are each shared by a field only an egg uses and one only a phoenix uses:
REM   laidOrHatched     an egg: when its family was laid      a phoenix: when it hatched
REM   feeOrPrice        an egg: the owner's fee               a phoenix: its price (0, not for sale)
REM   rewardOrAdvanced  an egg: the holder's reward           a phoenix: its last advance's lock time
REM Compiled by basic-sv-1.5-beta.mjs, beside this file (its compileCovenant, given a token's fields as its state),
REM this program gives that token's whole locking script, byte for byte.
DIM holder$33, born$32, feeOrPrice%8, laidOrHatched%5, phase%1, rewardOrAdvanced%8, stage%1, generation%2, owner$33, traits$42
REM what a spend pushes; a spend that does not use one pushes nothing for it. LOCKTIME is the spend's own lock
REM time, which NOT FINAL makes the network hold it to.
INPUT spend%1, newHolder$, header$, newPrice%8, newFee%8, newReward%8
REM the transaction this token came into existence in: born, or, until it first moves, the one it sits in
birth = born
IF SAMEBYTES(born, NUM2BIN(0, 32)) THEN birth = TXID
REM The hatch's working, done on every spend, as BASIC gives a value its place before any IF; only the hatch uses it.
REM The dice, a hash of the block hash: every trait a step down, none or up, all at once. A trait is a byte, the
REM trait plus 63 (0 to 126). Each half of the dice's first 21 bytes takes a trait of its own: the high halves of the
REM first 20, then their low halves, then the 21st byte's high half and its low half. Each is read by two tests: 5
REM added reaches 16 from 11 (up), 11 added stays below 16 to 4 (down). The ends are read the same way: 2 added
REM reaches 128 at the top (126, not up), 127 added reaches 128 from 1 (0, not down).
REM one: forty-two bytes of 01, five of them doubled three times, then two more
one = &H0101010101
one = CAT(one, one)
one = CAT(one, one)
one = CAT(one, one)
one = CAT(one, &H0101)
m = LEFT(one * 15, 21)
d = LEFT(SHA256(HASH256(header)), 21)
REM the high halves: each byte shifted down four bits, its low half kept (the bits from the byte before fall away)
hi = BITAND(RSHIFT(d, 4), m)
lo = BITAND(d, m)
REM the first 20 of each, then the 21st byte's two
hi20, hi1 = SPLIT(hi, 20)
lo20, lo1 = SPLIT(lo, 20)
n = CAT(CAT(hi20, lo20), CAT(hi1, lo1))
child = NUM2BIN(traits + BITAND(BITAND(NUM2BIN((n + one * 5) / 16, 42), one), BITXOR(BITAND(NUM2BIN((traits + one * 2) / 128, 42), one), one)) - BITAND(BITXOR(BITAND(NUM2BIN((n + one * 11) / 16, 42), one), one), BITAND(NUM2BIN((traits + one * 127) / 128, 42), one)), 42)
IF spend = 1 THEN
  REM replicate: anyone, from an egg: the egg back, a new egg for the replicator's key, the owner's fee, the
  REM holder's reward
  VERIFY phase = 1
  OUTPUT 0 = THIS WITH born = birth
  OUTPUT 1 = THIS WITH holder = newHolder, born = NUM2BIN(0, 32)
  OUTPUT 2 = PAY feeOrPrice TO owner
  OUTPUT 3 = PAY rewardOrAdvanced TO holder
ELSE IF spend = 6 THEN
  REM buy: anyone, a phoenix for sale: it goes to the buyer, its price to its holder
  VERIFY phase = 2
  VERIFY feeOrPrice > 0
  OUTPUT 0 = THIS WITH holder = newHolder, feeOrPrice = 0
  OUTPUT 1 = PAY feeOrPrice TO holder
ELSE
  SIGNED BY holder
  IF spend = 2 THEN
    REM transfer: free; a phoenix's price back to 0, an egg's fee kept (times 2 less its phase: 1 for an egg, 0 for a
    REM phoenix)
    OUTPUT 0 = THIS WITH holder = newHolder, born = birth, feeOrPrice = feeOrPrice * (2 - phase)
  ELSE IF spend = 4 THEN
    REM burn: an egg only; its bond goes where its holder sends it
    VERIFY phase = 1
  ELSE IF spend = 5 THEN
    REM price: what the phoenix sells for; 0, not for sale
    VERIFY phase = 2
    VERIFY newPrice >= 0
    OUTPUT 0 = THIS WITH feeOrPrice = newPrice
  ELSE
    REM the hatch, the advance and the burst each wait for a time of their own; the spend's lock time must reach it
    NOT FINAL
    IF spend = 3 THEN
      REM hatch: an egg, from its block's time less 34 minutes, with that block's header (the walk checks it is the
      REM block of the egg's birth, and its work); the phoenix not for sale, its first advance counted from now
      VERIFY phase = 1
      VERIFY SIZE(header) = 80
      REM the block's time: never before its family was laid (the speed limit), and at most the lock time plus 34
      REM minutes; WITHIN leaves out its top, so 2040 + 1
      VERIFY WITHIN(CAT(SUBSTR(header, 68, 4), &H00), laidOrHatched, LOCKTIME + 2041)
      OUTPUT 0 = THIS WITH phase = 2, traits = child, born = birth, laidOrHatched = LOCKTIME, feeOrPrice = 0, rewardOrAdvanced = LOCKTIME
    ELSE IF spend = 7 THEN
      REM advance: a growth stage, not before 21 hours after the last (the hatch, until the first), to stage 21
      VERIFY phase = 2
      VERIFY stage < 21
      VERIFY LOCKTIME >= rewardOrAdvanced + 75600
      OUTPUT 0 = THIS WITH stage = stage + 1, rewardOrAdvanced = LOCKTIME
    ELSE
      REM burst: a phoenix fully grown, not before its last advance; an egg, held as before, its holder the owner, the
      REM fees it sets, laid now, holding its generation in sats
      VERIFY spend = 8
      VERIFY phase = 2
      VERIFY stage = 21
      VERIFY newFee >= 1
      VERIFY newReward >= 1
      VERIFY LOCKTIME >= rewardOrAdvanced
      OUTPUT 0 = THIS WITH phase = 1, owner = holder, feeOrPrice = newFee, rewardOrAdvanced = newReward, generation = generation + 1, born = NUM2BIN(0, 32), laidOrHatched = LOCKTIME, stage = 0 HOLDING generation + 1
    END IF
  END IF
END IF
