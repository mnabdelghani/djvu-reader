# Publishing DjVu Reader

The `local-preview` publisher in package.json is a placeholder for local installation.
It must be replaced with the registered Marketplace publisher ID before publication.

1. Sign in at https://marketplace.visualstudio.com/manage and create or select a publisher.
2. Set `publisher` in package.json to its exact ID and run `npm install --package-lock-only`.
3. Run `npm run check`, extension-host tests, and `npm run package`.
4. For a first release, select **New extension → Visual Studio Code** on the publisher's
   management page and upload the resulting VSIX. For updates, use the existing extension's Update action.

## Automated releases

The repository includes `.github/workflows/publish.yml` for GitHub Actions OIDC
trusted publishing. Register the repository, workflow filename `publish.yml`, and
environment `marketplace` with the Marketplace trusted publishing policy. Create
the matching GitHub environment. Once this is configured, manually run **Publish Marketplace**.
It tests and publishes the current manifest version; increment the version for later releases.

The workflow requests only contents:read and id-token:write, and stores no Marketplace token.
The official publishing guide describes current account and authentication requirements:
https://code.visualstudio.com/api/working-with-extensions/publishing-extension

Do not paste credentials into source files, issues, or chat. The extension can also
be installed locally from the VSIX before Marketplace publishing is configured.
