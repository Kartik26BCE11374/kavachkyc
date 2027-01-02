/** Ambient depth layer: aurora bloom, perspective grid and a vignette horizon. */
export function Scene() {
  return (
    <div className="scene" aria-hidden="true">
      <div className="aurora aurora-a" />
      <div className="aurora aurora-b" />
      <div className="aurora aurora-c" />
      <div className="scene-grid" />
      <div className="scene-horizon" />
    </div>
  );
}
