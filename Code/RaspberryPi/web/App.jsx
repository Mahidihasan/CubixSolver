import { useEffect, useRef } from "react";
import { initializeCubeUI } from "./cubeController.js";
import { uiMarkup } from "./uiMarkup.js";

export default function App() {
  const mount = useRef(null);

  useEffect(() => initializeCubeUI(), []);

  return <div ref={mount} dangerouslySetInnerHTML={{ __html: uiMarkup }} />;
}
