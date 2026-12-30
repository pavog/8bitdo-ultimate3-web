/** How much room there is, for what CSS alone cannot arrange. The widths are the same in the styles:
 * from 1232 px a sidebar, from 720 px a rail, and below that tabs. The panel is beside the drawing from 996 px. */
import { MediaQuery } from "svelte/reactivity";
import { isSupported } from "../transport/usb";

/** There are tabs at the bottom, and everything is below each other. */
export const isPhone = new MediaQuery("(width < 720px)");
/** The panel is below the drawing instead of beside it. */
export const isStacked = new MediaQuery("(width < 996px)");
/** What the buttons send has room on both sides of the drawing. */
export const hasRoomBeside = new MediaQuery("(width >= 1700px)");
/** Somebody uses it with a finger: a phone or a tablet, however wide it is. */
export const isHandheld = new MediaQuery("(pointer: coarse)");

/** Some browsers on phones have USB, too, but the system there does not let go of the controller. */
export function canConnect(): boolean {
  return isSupported() && !isHandheld.current;
}
