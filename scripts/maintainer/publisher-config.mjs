// Parse JSONC without evaluating project code or build hooks on the host.
export function staticPublisherConfig(text) {
  let plain = "",
    string = false,
    escaped = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (string) {
      plain += c;
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === '"') string = false;
    } else if (c === '"') {
      string = true;
      plain += c;
    } else if (c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      plain += "\n";
    } else if (c === "/" && text[i + 1] === "*") {
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++;
      if (i === text.length) throw new Error("Unterminated JSONC comment");
      i++;
    } else plain += c;
  }
  let json = "";
  string = false;
  escaped = false;
  for (let i = 0; i < plain.length; i++) {
    const c = plain[i];
    if (string) {
      json += c;
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === '"') string = false;
    } else if (c === '"') {
      string = true;
      json += c;
    } else if (!(c === "," && /^\s*[}\]]/.test(plain.slice(i + 1)))) json += c;
  }
  const config = JSON.parse(json);
  if (
    config.name !== "branch-and-conquer" ||
    config.workers_dev !== true ||
    !/^\d{4}-\d{2}-\d{2}$/.test(config.compatibility_date ?? "") ||
    Object.keys(config).some(
      (key) =>
        !["name", "workers_dev", "compatibility_date", "assets"].includes(key),
    ) ||
    !config.assets ||
    Object.keys(config.assets).some((key) => key !== "directory") ||
    config.assets.directory !== "./apps/web/dist"
  )
    throw new Error(
      "Publisher supports the existing static game only. Review and extend the isolated pipeline before introducing runtime code, build hooks, new resources, or deployment targets",
    );
  return config;
}
