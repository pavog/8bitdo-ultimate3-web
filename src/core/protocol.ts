/** 8BitDo's configuration protocol: the requests and answers inside the vendor messages of a controller.
 *
 *     request: 04 | u16 command | u16 parameter | u16 length | u16 crc | u32 total | u32 offset | data
 *     answer:  u16 4 | u16 command | u16 length | u16 crc | u32 total | u32 offset | data
 *
 * See `docs/PROTOCOL.md`. Only the commands in `COMMANDS` can be sent, and all of them are about the configuration. */
import { COMMANDS, MODEL, PROTOCOL } from "./format";
import { viewOf } from "./bytes";

const REQUEST_HEADER_SIZE = 17;

export type Command = keyof typeof COMMANDS;

export interface Reply {
  command: number;
  /** What the controller announces. `data` is shorter if the message was cut off. */
  length: number;
  offset: number;
  data: Uint8Array;
}

interface Fields {
  parameter?: number;
  length?: number;
  total?: number;
  offset?: number;
  data?: Uint8Array;
}

function build(command: Command, { parameter = 0, length = 0, total = 0, offset = 0, data }: Fields): Uint8Array {
  const request = new Uint8Array(REQUEST_HEADER_SIZE + (data?.length ?? 0));
  const view = viewOf(request);
  view.setUint8(0, PROTOCOL.channel);
  view.setUint16(1, COMMANDS[command], true);
  view.setUint16(3, parameter, true);
  view.setUint16(5, length, true);
  view.setUint32(9, total, true);
  view.setUint32(13, offset, true);
  if (data) request.set(data, REQUEST_HEADER_SIZE);
  return request;
}

export function buildRead(offset: number, length: number): Uint8Array {
  return build("read", { length, total: MODEL.configSize, offset });
}

/** Changes nothing for good until `buildSave` follows. */
export function buildWrite(offset: number, data: Uint8Array): Uint8Array {
  return build("write", { length: data.length, total: MODEL.configSize, offset, data });
}

export function buildSave(): Uint8Array {
  return build("save", { parameter: PROTOCOL.saveParameter });
}

/** Whether the controller reports what is pressed. */
export function buildReports(areOn: boolean): Uint8Array {
  return build("reports", { parameter: areOn ? 1 : 0 });
}

/** The answer in a vendor message, or `null` if the message is something else. */
export function parseReply(payload: Uint8Array): Reply | null {
  if (payload.length < PROTOCOL.replyHeaderSize) return null;
  const view = viewOf(payload);
  if (view.getUint16(0, true) !== PROTOCOL.channel) return null;
  const [command, length] = [view.getUint16(2, true), view.getUint16(4, true)];
  const start = PROTOCOL.replyHeaderSize;
  return { command, length, offset: view.getUint32(12, true), data: payload.slice(start, start + length) };
}

/** CRC-16/MCRF4XX (reflected 0x8408, start value 0xFFFF), the checksum of a configuration record. */
export function crc16(data: Uint8Array): number {
  let crc = 0xffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >> 1) ^ 0x8408 : crc >> 1;
  }
  return crc;
}
