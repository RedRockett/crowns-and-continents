# Crowns & Continents

Medieval real-time strategy in the browser. 1 to 4 players, ten civilizations, computer opponents, a playable tutorial, an eight-chapter story campaign, online rooms with 4-letter codes, English and Serbian.

## Run it on your computer

1. Install Node.js 18 or newer from https://nodejs.org
2. Unzip this folder and open a terminal in it.
3. Run `npm install`
4. Run `npm start`
5. Open http://localhost:3000. Open a second browser window to test a room with yourself.

## Put it online (Render)

1. On https://github.com/new create an empty repository named `crowns-and-continents`. Do not add a README, .gitignore or license.
2. Open a terminal in this folder and run `git push -u origin main`. The first time, a browser window asks you to sign in to GitHub.
3. On https://dashboard.render.com choose New, Blueprint, and pick the repository. Render reads `render.yaml`, so there is nothing to fill in. (New, Web Service also works: build `npm install`, start `npm start`, plan Free.)
4. Open the address Render gives you.

## Send an update

Change or replace the files in this folder, then run:

    git add -A
    git commit -m "Update"
    git push

Render rebuilds by itself after each push. Updating ends matches that are running.

Free Render services fall asleep when nobody visits, so the first load can take about a minute. If the server restarts, running matches are lost.

## Where things are

| File | What it does |
|---|---|
| `public/js/data.js` | Every number: units, buildings, technologies, civilizations, maps. Change balance here. |
| `public/js/map.js` | Random maps |
| `public/js/sim.js` | Rules of the game |
| `public/js/ai.js` | Computer players |
| `public/js/tutorial.js` | Lessons of the playable tutorial |
| `public/js/campaign.js` | The Broken Road: story, missions, objectives |
| `public/js/world.js` | Map on the campaign screen |
| `public/js/models.js` | 3D models, built in code |
| `public/js/render.js` | Drawing, fog of war, minimap |
| `public/js/main.js` | Menus, controls, panels |
| `public/js/text.js` | Interface text in both languages |
| `public/js/audio.js` | Sounds and music, synthesized |
| `server.js` | Web server, rooms, match clock |

## How online play works

The server does not run the game. Ten times per second it sends everyone the same list of commands, and each browser computes the same match from it. So `sim.js`, `map.js` and `ai.js` must never use `Math.random`, `Math.sin`, the clock or anything from the screen. If the server notices two browsers disagree, it tells the players.

A player who loses connection has 20 seconds before the computer takes over, and can return by reloading the page.

Because every browser holds the whole match, a dishonest player could modify their copy to see through the fog. That is fine among friends, but not for ranked play.

## Tests

`npm test` plays full computer-vs-computer matches, lets a bot play every campaign chapter (`node test/campaign.mjs -d` for all three difficulties), checks that a match replays identically, and runs an online match with a dropped and returning player.

Includes three.js r170 (MIT license) in `public/lib`.
