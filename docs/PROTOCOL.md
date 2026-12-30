# Protocol of the Ultimate 3-mode Controller for Xbox on the cable

Everything here was seen on a real controller (`2dc8:201b`, USB version 2.00) unless it is marked as an assumption.
All numbers are little endian.

## USB

The controller has no HID interface.
Interface 0 (`ff/47/d0`) speaks GIP, the protocol of Xbox controllers, over two interrupt endpoints: `0x81` in and `0x01` out, 64 bytes each.
Interface 1 is audio and stays untouched.

The controller only gets power from the cable at first: it appears on USB after its Xbox button was pressed.
Without any use it left USB again after 57 seconds, and after 58 another time, so the button has to be pressed again.

macOS leaves the controller unconfigured, and then it starts over once after about 2 seconds.
After the configuration is set, macOS needs 13 to 17 ms to create the interfaces, so the page waits before it claims one.

## Session

1. Send Identify (`04 20 01 00`).
2. The controller answers with a 244-byte message in fragments.
   The first and the last one want an acknowledgement.
3. Send power on (`05 20 01 01 00`).
4. Send the light of the Xbox button (`0a 20 01 03 00 01 14`) and "authentication done" (`06 20 01 02 01 00`).

The last two are what the Linux driver `xpad` sends to this controller too.
Without them the controller only reports its buttons: LT, RT and the sticks sent nothing at all.
Directly after them all of them arrived, the triggers from 0 to 1023 and the sticks up to both ends.
Which of the two messages makes the difference was not tried.

GIP devices announce themselves with message `02` after they are plugged in.
A controller that was already in use did not send it, so the page does not depend on it.

## Vibration

GIP message `09` without options runs the motors, as on other Xbox controllers:

```
00 | 0f = all four motors | left trigger | right trigger | left grip | right grip | ff | 00 | 00
```

The strengths are percent.
`ff` is the duration in hundredths of a second, then come a pause and a number of repetitions, which stay 0.
The next message replaces the one before, and one with all strengths 0 stops the motors.
The controller does not answer.

## Configuration channel

Requests travel in GIP message `0x13`, always 60 bytes, padded with zeros.
Answers come in GIP message `0x12`.

```
request: 04 | u16 command | u16 parameter | u16 length | u16 crc = 0 | u32 total | u32 offset | data
answer:  u16 4 | u16 command | u16 length | u16 crc = 0 | u32 total | u32 offset | data
```

The answer repeats command, total and offset of its request.

| Command | Meaning |
|---|---|
| `1` | write a block |
| `2` | read a block, 32 bytes per request |
| `6` | save what was written, with parameter 0 |
| `7` | input reports off (parameter 0) or on (parameter 1) |

Channel 5 (first byte `05`) reaches the bootloader on sibling models.
The page does not implement it.

## Configuration record

The record is **532 bytes** long: a read across that offset comes back shortened, even if the request names a larger total.
It has a 4-byte header and three profiles of 176 bytes.
A controller on which nothing was ever saved returns `ff ff ff 02` followed by `ff` only.

Every mode of the controller has a record of its own.
On the cable, it returns the one for the cable.

### Header

| Offset | Size | Field |
|---|---|---|
| `0x00` | 2 | checksum, set by the controller when it saves |
| `0x02` | 1 | active profile, 0 to 2, everything above means none; the controller ignores a written value |
| `0x03` | 1 | the mode that the record belongs to: `02` cable, `03` Bluetooth |

The checksum is the CRC-16 of the bytes `0x02` to `0x213` (reflected polynomial `0x8408`, start value `0xffff`).

### Profile

This layout is the one of the Ultimate Wired Controller for Xbox, read from 8BitDo's Android app "Ultimate Software" 1.3.5.
For the 3-mode, the flags, the mapping of P1 and P2 and the active profile are confirmed by their effect.
That the other fields are the same too is still an assumption.

Offsets from the start of a profile at `0x04 + 0xb0 * number`:

| Offset | Size | Field | Without a valid flag |
|---|---|---|---|
| `0x00` | 4 | flag of the profile | profile is empty |
| `0x04` | 4 | unknown | |
| `0x08` | 32 | name, up to 16 characters in UTF-16 little endian, ends at a 0 | |
| `0x28` | 4 | flag of the mapping | |
| `0x2c` | 20 x 4 | key code per button | every button is itself, Star is Swap, P1 and P2 are nothing |
| `0x7c` | 4 | flag of the vibration | |
| `0x80` | 4 x 4 | vibration as floats: left grip, right grip, left trigger, right trigger | full |
| `0x90` | 4 | flag of the sticks | |
| `0x94` | 4 | left start, left end, right start, right end | 0, 128, 0, 128 |
| `0x98` | 4 | flag of the triggers | |
| `0x9c` | 4 | left start, left end, right start, right end | 0, 255, 0, 255 |
| `0xa0` | 4 | flag of the special features | |
| `0xa4` | 4 | feature bits | 0 |
| `0xa8` | 6 | unknown | |
| `0xae` | 2 | `55 bb` on the cable, written by the controller itself into all three profiles some time after the first one was saved; meaning unknown | |

A flag is valid when it is `0x20200911`.

Buttons in the order of the mapping: A, B, X, Y, LB, RB, LT, RT, L3, R3, View, Menu, Star, Xbox, Up, Down, Left, Right, P1, P2.
The app's code calls the star button "share", but its picture points at the star between View and Menu.
The share button below it has no place in the mapping.
Seen from the front, P1 is the right paddle and P2 the left one.

Key codes that a button can send:

| Code | Button | Code | Button | Code | Button |
|---|---|---|---|---|---|
| `0x00000001` | Menu | `0x00000100` | Down | `0x00010000` | Turbo |
| `0x00000002` | L3 | `0x00000200` | Up | `0x00020000` | Xbox |
| `0x00000004` | R3 | `0x00000400` | LB | `0x00400000` | Screenshot |
| `0x00000008` | View | `0x00000800` | RB | `0x00800000` | Turbo 3 |
| `0x00000010` | X | `0x00001000` | B | `0x01000000` | Auto turbo |
| `0x00000020` | Y | `0x00002000` | A | `0x08000000` | Swap |
| `0x00000040` | Right | `0x00004000` | LT | `0x00000000` | nothing |
| `0x00000080` | Left | `0x00008000` | RT | | |

Every button can send another button or nothing, and only Star, P1 and P2 can also send Swap.

Feature bits, named after the labels of the switches in the app:

| Bit | Meaning | Bit | Meaning |
|---|---|---|---|
| `0x0001` | invert left stick X | `0x0400` | swap right stick and triggers |
| `0x0002` | invert left stick Y | `0x0800` | motion sensitivity |
| `0x0004` | invert right stick X | `0x1000` | disable the dead zone |
| `0x0008` | invert right stick Y | `0x2000` | D-pad outputs only four directions |
| `0x0010` | swap the sticks | `0x4000` | disable the vibration of the triggers |
| `0x0080` | swap the triggers | `0x8000` | disable the vibration of the grips |
| `0x0100` | swap D-pad and left stick | | |

The app also sets or clears `0x0800` whenever one of the last two is switched, so that bit alone says little.

Vibration has two encodings, depending on the firmware of the Ultimate Wired.
Before version 1.2 the float is a factor from 0 to 1 in steps of 0.2.
From version 1.2 on it is a whole number, start in percent plus 256 times the end in percent.
Which one the 3-mode uses is unknown.

## Saving

1. Turn the input reports off with command `7`.
2. Send command `1` with parameter 0 for every block of 32 bytes, total is the size of the whole record.
   The answer repeats length and offset of the block.
3. Send command `6` with parameter 0, without length, total and offset.
4. Turn the input reports on again, read the record and compare.

The page always sends the header that it has just read.
It sends no block twice, and it does not save if the answer to a block is missing.

This was tried on a real controller:

- With a new name for the first profile, only the name and the checksum were different afterwards.
- The new name was still there after the cable had been unplugged and plugged in again.
- After one press of the profile button (the small one below the three lights), the active profile changed from `ff` to `00`, and P1 and P2 sent what the profile says.

Not known yet:

- how the profile button goes on from there, to the other profiles and back to none
- whether the places of the other fields are right too (sticks, triggers, vibration, options)
