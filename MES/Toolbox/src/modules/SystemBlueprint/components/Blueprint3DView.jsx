import React, { useMemo, useState } from 'react';
import { Layers } from 'lucide-react';
import Css3DStage, { Css3DLayer } from '../../../shared/components/Css3DStage';

function MobileLayerStack({ orderedLayers, nodesByLayer, onNodeClick }) {
  return (
    <div className="space-y-3">
      {orderedLayers.map((layer) => {
        const layerNodes = nodesByLayer[layer.id] || [];
        return (
          <div
            key={layer.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: layer.color }}
                />
                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {layer.name_th}
                </span>
              </div>
              <span className="text-[11px] font-semibold text-slate-500 tabular-nums shrink-0">
                {layerNodes.length} โหนด
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {layerNodes.map((node) => (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => onNodeClick(node)}
                  className="min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-800 dark:text-slate-200 text-left"
                >
                  {node.title}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Blueprint3DView
 * Interactive 5-layer isometric exploded architecture view for SystemBlueprint.
 */
export default function Blueprint3DView({ layers = [], nodesByLayer = {}, onNodeClick }) {
  const [exploded, setExploded] = useState(true);
  const [focusedLayerId, setFocusedLayerId] = useState('ALL');

  const orderedLayers = useMemo(
    () => [...layers].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [layers]
  );

  return (
    <div className="space-y-3">
      {/* Compact Top Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFocusedLayerId('ALL')}
            className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              focusedLayerId === 'ALL'
                ? 'bg-slate-900 text-white dark:bg-blue-600'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            ทั้งหมด
          </button>
          {orderedLayers.map((layer) => {
            const isFocused = focusedLayerId === layer.id;
            return (
              <button
                key={layer.id}
                type="button"
                onClick={() => setFocusedLayerId(isFocused ? 'ALL' : layer.id)}
                className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isFocused
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: layer.color }}
                />
                <span>{layer.id.split('_')[0]}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setExploded((prev) => !prev)}
          className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Layers className="w-3.5 h-3.5" />
          {exploded ? 'รวมชั้น' : 'แยกชั้น 3D (Exploded View)'}
        </button>
      </div>

      {/* 3D Interactive Stage */}
      <Css3DStage
        showControls
        enableZoom
        enablePan
        sway={3}
        initialRx={56}
        initialRz={-30}
        className="h-[520px] w-full rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden"
        mobileFallback={
          <MobileLayerStack
            orderedLayers={orderedLayers}
            nodesByLayer={nodesByLayer}
            onNodeClick={onNodeClick}
          />
        }
      >
        <div
          className="w-full h-full flex items-center justify-center"
          style={{ transformStyle: 'preserve-3d' }}
        >
          <div className="relative w-[520px] h-[290px]" style={{ transformStyle: 'preserve-3d' }}>
            {orderedLayers.map((layer, idx) => {
              const layerNodes = nodesByLayer[layer.id] || [];
              const isDimmed = focusedLayerId !== 'ALL' && focusedLayerId !== layer.id;
              const isFocused = focusedLayerId === layer.id;

              return (
                <Css3DLayer
                  key={layer.id}
                  z={idx * 24}
                  exploded={exploded}
                  explodeOffset={idx * 58}
                  className="absolute inset-0"
                >
                  <div
                    className={`h-full w-full rounded-2xl border bg-slate-900/90 p-3.5 text-slate-100 shadow-2xl transition-opacity duration-300 flex flex-col justify-between ${
                      isDimmed ? 'opacity-25' : 'opacity-100'
                    } ${isFocused ? 'ring-2 ring-blue-400' : ''}`}
                    style={{ borderColor: layer.color }}
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: layer.color }}
                        />
                        <span className="text-xs font-bold tracking-wide truncate">
                          {layer.id.replace(/^[L0-9]+_/, '')} — {layer.name_th}
                        </span>
                      </div>
                      <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-300 tabular-nums shrink-0">
                        {layerNodes.length} โหนด
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5 overflow-hidden py-1.5">
                      {layerNodes.length === 0 ? (
                        <span className="text-[11px] text-slate-500">
                          ไม่มีโหนดตามตัวกรองปัจจุบัน
                        </span>
                      ) : (
                        layerNodes.map((node) => (
                          <button
                            key={node.id}
                            type="button"
                            onClick={() => onNodeClick(node)}
                            className="px-2 py-1 rounded-md bg-slate-800/95 hover:bg-slate-700 border border-slate-700/80 text-[11px] font-medium text-slate-100 transition-colors cursor-pointer max-w-[160px] truncate"
                            title={node.title}
                          >
                            {node.title}
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </Css3DLayer>
              );
            })}
          </div>
        </div>
      </Css3DStage>
    </div>
  );
}
