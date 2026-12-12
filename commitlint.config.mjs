// Commit message convention: Angular style, enforced by commitlint on `commit-msg`.
export default {
  extends: ["@commitlint/config-conventional"],
  rules: {
    // Scope is limited to top-level modules so history stays greppable.
    "scope-enum": [
      2,
      "always",
      ["core", "tools", "server", "config", "deps", "docs", "tests", "examples", "ci", "release"],
    ],
  },
};
