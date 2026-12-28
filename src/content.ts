import { openHistory, startHistory } from "./history";
import { startLists } from "./lists";
import { startReading } from "./reading";

function start() {
  openHistory();
  startHistory();
  void startLists();
  void startReading();
}
// AO3 lets Chrome load the next chapter in advance. Nothing should count until the reader is really there.
if ((document as { prerendering?: boolean }).prerendering) document.addEventListener("prerenderingchange", start, { once: true });
else start();
