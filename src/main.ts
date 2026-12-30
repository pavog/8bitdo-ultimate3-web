import { mount } from "svelte";
import App from "./App.svelte";
import "./app.css";
import { loadSettings } from "./state/settings.svelte";

loadSettings();
mount(App, { target: document.getElementById("app")! });
