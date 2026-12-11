import type { TraceSpanSummary } from "@lens/contracts";
import ELK from "elkjs/lib/elk-api";
import ElkWorker from "elkjs/lib/elk-worker.min.js?worker";
import { buildExpandedTraceGraph } from "../modules/observability/utils/trace-graph";
import {
  normalizeTraceGraphLayout,
  traceGraphElkInput,
} from "../modules/observability/utils/trace-graph-layout";

const elk = new ELK({ workerFactory: () => new ElkWorker() });

self.addEventListener(
  "message",
  (event: MessageEvent<{ requestId: number; spans: TraceSpanSummary[] }>) => {
    const { requestId, spans } = event.data;
    const graph = buildExpandedTraceGraph(spans);

    if (graph.limitExceeded || graph.nodes.length === 0) {
      self.postMessage({ requestId, graph: serializableGraph(graph) }, { transfer: [] });
      return;
    }

    void elk.layout(traceGraphElkInput(graph)).then(
      (result) => {
        self.postMessage(
          {
            requestId,
            graph: serializableGraph(graph),
            layout: normalizeTraceGraphLayout(result),
          },
          { transfer: [] },
        );
      },
      (error: unknown) => {
        self.postMessage(
          {
            requestId,
            error: error instanceof Error ? error.message : String(error),
          },
          { transfer: [] },
        );
      },
    );
  },
);

function serializableGraph(graph: ReturnType<typeof buildExpandedTraceGraph>) {
  return {
    nodes: graph.nodes,
    edges: graph.edges,
    spanToNodeEntries: [...graph.spanToNodeId.entries()],
    limitExceeded: graph.limitExceeded,
  };
}
