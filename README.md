# skills

Agent skills by Christophorus.

## Oslo

A skill that helps your agent set up Oslo, a growth tool for a trading product built on onchain data:
segments, triggers, message checks, experiments and data health.

```
npx skills add Christophorusan/skills --skill oslo
```

It comes with a starter app you can run in two minutes, on a local database, with no account:
a home screen of widgets you add and remove like apps, and one contact format everywhere
(name, value, fit, stage). Bring your own contacts from any CSV.

```
cd skills/oslo/app && npm install && npm run setup && npm run sample && npm run score && npm start
```

Read how it was built: https://christophorusan.github.io/oslo/

## License

MIT. See [LICENSE](LICENSE).
