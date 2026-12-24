# Local mobile preview

This tool runs a phone-sized WebKit layout test with fictional sample data. It does not sign in or connect to Firebase. Screenshots are saved in `/tmp/2gether-mobile-preview/` and are not part of the website.

In a Terminal:

```sh
cd "/Users/carlos/RamsayOne Dropbox/Carlos Lopez/Maria/tools/mobile-preview"
npm test
```

For an interactive sample preview, run `npm run preview`, then run **Browser: Open Integrated Browser** from VS Code's Command Palette and open `http://127.0.0.1:4173/tools/mobile-preview/fixture.html`. Use its device-emulation control to select a phone. Stop the server with Control-C.

The VS Code Playwright extension can discover `playwright.config.cjs` and run `mobile.spec.cjs` from the Testing view. This preview approximates a phone; it cannot reproduce all iPhone Safari, keyboard, push notification, or installed-web-app behavior.

`node_modules` is a local link to the separately installed testing package, not an app dependency. Do not upload it, screenshots, or test results to GitHub. To reinstall the package, run `npm install --prefix "$HOME/.local/share/2gether-mobile-preview" @playwright/test` and `npx playwright install webkit` from this folder.
