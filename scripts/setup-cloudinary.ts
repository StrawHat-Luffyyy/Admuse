// Creates or fixes the upload preset that generated ads are stored with, so
// another project's default preset can't change them. Safe to repeat.
//
//   npm run setup:cloudinary

import "dotenv/config";
import { cloudinary, credentials, isNotFound, withTimeout } from "@/lib/cloudinary/client";
import { RESULTS_PRESET } from "@/lib/cloudinary/generate";

const settings = {
  unsigned: false,
  overwrite: false,
  unique_filename: false,
  use_filename: false,
  asset_folder: "generations",
};

async function main() {
  const options = { ...credentials(), ...settings };
  try {
    await withTimeout(cloudinary.api.update_upload_preset(RESULTS_PRESET, options));
  } catch (error) {
    if (!isNotFound(error)) throw error;
    await withTimeout(cloudinary.api.create_upload_preset({ ...options, name: RESULTS_PRESET }));
  }
  const preset = (await withTimeout(cloudinary.api.upload_preset(RESULTS_PRESET, credentials()))) as { unsigned: boolean; settings: object };
  console.log(`${RESULTS_PRESET} is ready. Signed only: ${!preset.unsigned}. Settings: ${JSON.stringify(preset.settings)}`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : (error as { error?: { message?: string } })?.error?.message;
  console.error(message ?? "The setup stopped on an unknown error.");
  process.exitCode = 1;
});
