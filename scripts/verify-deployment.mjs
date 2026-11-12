import {
  deploymentManifest,
  waitForDeploymentAssets,
} from "./maintainer/deployed-assets.mjs";

const [baseUrl, expectedRevision, testedWork] = process.argv.slice(2);
if (!baseUrl || !/^[a-f0-9]{40}$/.test(expectedRevision ?? "")) {
  throw new Error(
    "Usage: node scripts/verify-deployment.mjs <url> <commit SHA> [tested snapshot]",
  );
}
if (testedWork) {
  const manifest = deploymentManifest(testedWork, expectedRevision);
  await waitForDeploymentAssets(baseUrl, manifest);
  console.log(
    `Verified ordinary entry page and ${manifest.length} exact deployed assets`,
  );
}
let observed;
for (let attempt = 0; attempt < 12; attempt++) {
  const url = new URL("/build-info.json", baseUrl);
  url.searchParams.set("revision", expectedRevision);
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (response.ok) {
      observed = await response.json();
      if (observed.revision === expectedRevision) {
        console.log(`Verified deployed commit ${expectedRevision}`);
        process.exit(0);
      }
    }
  } catch (error) {
    observed = String(error);
  }
  await new Promise((resolve) => setTimeout(resolve, 5000));
}
throw new Error(`Deployment revision mismatch: ${JSON.stringify(observed)}`);
