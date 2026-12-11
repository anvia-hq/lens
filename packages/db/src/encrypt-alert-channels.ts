import { loadConfig } from "@lens/config";
import { createPostgres, migrateAlertChannelSecrets, rotateAlertChannelSecrets } from "./index.js";
import { loadAlertSecretKeyring } from "./alert-secrets.js";

const mode = process.argv[2] === "rotate" ? "rotate" : "migrate";

const config = loadConfig();
const postgres = createPostgres(config);
try {
  const keyring = loadAlertSecretKeyring(process.env);
  const result =
    mode === "rotate"
      ? await rotateAlertChannelSecrets(postgres.db, keyring)
      : await migrateAlertChannelSecrets(postgres.db, keyring);
  console.log(
    `alert channel secrets ${mode}: scanned=${result.scanned} updated=${result.encrypted} skipped=${result.skipped} activeKey=${keyring.active.id}`,
  );
} finally {
  await postgres.close();
}
