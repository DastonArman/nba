/** Prints a saved welcome as the site keeps it, for scripts/friends-check.mjs to put in a local copy. */
import { postersOf } from "../src/welcome";
import { welcomeFixture } from "./welcome-fixture";
console.log(JSON.stringify({ at: Date.now(), posters: postersOf(welcomeFixture()) }));
