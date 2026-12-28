// Calorie estimate: revised Harris-Benedict equation (Roza and Shizgal, 1984)
const $ = (id) => document.getElementById(id);
const units = { age: "years", height: "cm", weight: "kg" };
function estimate() {
  const [age, height, weight] = ["age", "height", "weight"].map((id) => {
    document.querySelector(`output[for=${id}]`).textContent = `${$(id).value} ${units[id]}`;
    return Number($(id).value);
  });
  const resting = $("sex").value === "m"
    ? 88.362 + 13.397 * weight + 4.799 * height - 5.677 * age
    : 447.593 + 9.247 * weight + 3.098 * height - 4.33 * age;
  $("kcal").textContent = (Math.round((resting * Number($("activity").value)) / 10) * 10).toLocaleString("en-IN");
}
$("calories").addEventListener("input", estimate);
$("calories").addEventListener("submit", (e) => e.preventDefault());
estimate();

// DevAssist routes, matching the rules in the project's agent/nodes.py
const reasons = {
  docs: "It names a framework, so DevAssist searches the documentation.",
  both: "It names a framework and asks for the latest version, so DevAssist checks the documentation and the web.",
  none: "It needs no lookup, so the question goes straight to the local model.",
};
const buttons = [...document.querySelectorAll("#routes button")];
for (const button of buttons) {
  button.addEventListener("click", () => {
    for (const b of buttons) b.setAttribute("aria-pressed", b === button);
    $("route-text").textContent = reasons[button.dataset.route];
    // The words still work if the 3D scene could not start
    import("./scene.js").then((scene) => scene.setRoute(button.dataset.route)).catch(() => {});
  });
}
