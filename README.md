# Dwarpal

An experimental language that compiles to JavaScript, where every function and package must declare what it can access.

```
function notes() permits fs.read("./data") {
  return readFile("./data/notes.txt");
}
```

## What it does
- Permissions per function: `fs`, `net`, `env`
- A caller must hold every permission of the function it calls
- Packages list their permissions in `dwarpal.json`
- You approve a package once; any change needs approval again

## Try it
```
npm install
npm start -- examples/hello.my
npm test
```
## Try it
```
npm install
npm run demo
npm test
```

The demo installs a package, approves it, then shows a sneaky update being blocked.
## Status
Early prototype. Do not use it to run untrusted code in production.
It has not had an outside security review.
It cannot use npm packages yet.
