import { AlertDialog } from "@kobalte/core/alert-dialog";
import { createSignal } from "solid-js";
import { BulbIcon } from "./ScreenCard";

/**
 * A small button showing the paired light's name. Tapping it asks whether
 * to forget the light; confirming calls `onForget`.
 */
export function ForgetLightButton(props: { name: string | null; onForget: () => Promise<void> }) {
	const [open, setOpen] = createSignal(false);
	const [busy, setBusy] = createSignal(false);
	const lightName = () => props.name ?? "this light";

	async function forget() {
		setBusy(true);
		await props.onForget();
		setBusy(false);
		setOpen(false);
	}

	return (
		<AlertDialog open={open()} onOpenChange={setOpen}>
			<AlertDialog.Trigger
				aria-label={`${lightName()}: light options`}
				class="flex h-11 max-w-[60%] items-center gap-2 rounded-full border border-blue-400/15 bg-surface/70 px-4 text-sm text-blue-100/60 transition outline-none hover:border-blue-400/30 hover:text-blue-100/90 focus-visible:ring-2 focus-visible:ring-blue-400"
			>
				<BulbIcon class="size-4 shrink-0" />
				<span class="truncate">{lightName()}</span>
			</AlertDialog.Trigger>
			<AlertDialog.Portal>
				<AlertDialog.Overlay class="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm" />
				<div class="fixed inset-0 z-50 grid place-items-center p-6">
					<AlertDialog.Content class="w-full max-w-md rounded-3xl border border-blue-400/15 bg-surface p-7 shadow-2xl shadow-black/60 outline-none">
						<AlertDialog.Title class="text-2xl font-light text-blue-50">
							Forget {lightName()}?
						</AlertDialog.Title>
						<AlertDialog.Description class="mt-3 text-blue-100/70">
							The panel will disconnect from this light and go back to the pairing screen.
							Your saved colors and presets are kept.
						</AlertDialog.Description>
						<div class="mt-7 flex gap-3">
							<AlertDialog.CloseButton class="h-14 flex-1 rounded-2xl border border-blue-400/25 text-lg text-blue-100/80 transition outline-none hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-blue-400">
								Cancel
							</AlertDialog.CloseButton>
							<button
								type="button"
								disabled={busy()}
								onClick={forget}
								class="h-14 flex-1 rounded-2xl bg-red-500/90 text-lg font-semibold text-white transition outline-none hover:bg-red-500 focus-visible:ring-2 focus-visible:ring-red-300 disabled:opacity-50"
							>
								Forget
							</button>
						</div>
					</AlertDialog.Content>
				</div>
			</AlertDialog.Portal>
		</AlertDialog>
	);
}
