import { mount } from "svelte";
import App from "./App.svelte";
// The colors, page bar and "Try this" box shared by all the course demos.
import "../../shared/css/demo-styles.css";
import "./styles/app.css";

const app = mount(App, { target: document.getElementById("app")! });

export default app;
