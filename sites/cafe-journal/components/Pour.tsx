import { PinScrub, ShaderFill } from "@/motion";

/*
  The signature moment, on the home page only. The section pins and the cup, seen from above,
  fills with crema as the visitor scrolls: --p (0 to 1, set by PinScrub) scales the crema inside
  the rim. With reduced motion nothing pins and the cup is full.
*/
export function Pour() {
  return (
    <PinScrub length={1.5} className="dark-panel flex min-h-[100svh] flex-col justify-center px-5 py-16 md:px-10">
      <div className="grid items-center gap-10 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-16">
        <div className="relative mx-auto aspect-square w-[min(64vw,46svh)] rounded-full border border-[var(--muted)] md:w-[min(34vw,60svh)]" aria-hidden="true">
          <div className="absolute inset-[5%] overflow-hidden rounded-full" style={{ transform: "scale(calc(0.08 + var(--p) * 0.92))" }}>
            <ShaderFill kind="warp" colors={["#c98a4b", "#f0d9b5", "#6b3f1d"]} speed={0.6} />
          </div>
        </div>
        <div>
          <p className="label">What sets it apart</p>
          <h2 className="display mt-4 max-w-[16ch] text-[clamp(2rem,4.6vw,4.2rem)] leading-[1.02]">[CLIENT: the one thing that makes the cafe different, as a short line]</h2>
          <p className="mt-6 max-w-[46ch] text-[color:var(--muted)]">[CLIENT: two sentences that back up that one difference]</p>
        </div>
      </div>
    </PinScrub>
  );
}
