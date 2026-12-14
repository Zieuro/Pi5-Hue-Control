import { createSignal } from "solid-js";

export default function App() {
  const [isOn, setIsOn] = createSignal(false);

  async function toggle() {
    const next = isOn() ? "off" : "on";
    const res = await fetch(`/api/light/${next}`, { method: "POST" });
    if (res.ok) setIsOn(!isOn());
  }

  return <button onClick={toggle}>Light: {isOn() ? "on" : "off"}</button>;
}