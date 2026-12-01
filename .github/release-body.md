## CloneAcademy

A desktop client for Khan Academy with its own interface. Sign in once and
keep learning from the sidebar: home, your courses, profile and lessons.

### macOS (Apple Silicon)

Download `CloneAcademy-*-arm64.zip`, unzip it and move `CloneAcademy.app` to
`/Applications`.

The app is **unsigned and not notarized**, so macOS refuses to open it on
first launch. Either right-click the app, choose **Open**, then **Open** again,
or run:

```sh
xattr -dr com.apple.quarantine /Applications/CloneAcademy.app
```

Once installed, CloneAcademy checks GitHub for newer releases and updates
itself. A card at the bottom of the sidebar shows the update; choose
**Update & restart** to install it. Checksums for every download are in
`SHA256SUMS`.
