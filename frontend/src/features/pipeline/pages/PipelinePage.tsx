import { useState } from "react";
import { DealForm } from "../../deals";
import { Board } from "../components/Board";
import "../pipeline.css";

export function PipelinePage() {
  const [adding, setAdding] = useState(false);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Pipeline</h1>
          <div className="accent">Drag a deal to move it between stages</div>
        </div>
        <button type="button" className="btn" onClick={() => setAdding(true)}>
          Add deal
        </button>
      </div>
      <Board />
      {adding && <DealForm onClose={() => setAdding(false)} />}
    </>
  );
}
