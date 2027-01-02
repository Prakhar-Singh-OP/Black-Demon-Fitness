import React, { useRef } from "react";
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
  useTransform,
} from "framer-motion";
import { Box, Layers } from "lucide-react";

export function SpatialModeToggle({
  spatial3D,
  onToggle,
}: {
  spatial3D: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-xl liquid-glass-panel text-xs font-medium text-white hover:border-[#E32636]/50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
      aria-pressed={spatial3D}
    >
      {spatial3D ? (
        <Box className="h-3.5 w-3.5 text-[#E32636]" />
      ) : (
        <Layers className="h-3.5 w-3.5 text-[#A1A1AA]" />
      )}
      <span>{spatial3D ? "Spatial 3D: On" : "Flat 2D View"}</span>
    </button>
  );
}

export function SpatialGlassStage({
  spatial3D,
  className = "",
  children,
}: {
  spatial3D: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const pointerX = useMotionValue(0.5);
  const pointerY = useMotionValue(0.5);

  const smoothX = useSpring(pointerX, { stiffness: 180, damping: 24, mass: 0.5 });
  const smoothY = useSpring(pointerY, { stiffness: 180, damping: 24, mass: 0.5 });

  const rotateY = useTransform(smoothX, [0, 1], [-8, 8]);
  const rotateX = useTransform(smoothY, [0, 1], [7, -5]);

  const glareX = useTransform(smoothX, [0, 1], ["0%", "100%"]);
  const glareY = useTransform(smoothY, [0, 1], ["0%", "100%"]);
  const glareBg = useMotionTemplate`radial-gradient(520px circle at ${glareX} ${glareY}, rgba(255,255,255,0.12), transparent 62%)`;

  const updatePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!spatial3D || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    pointerX.set(x);
    pointerY.set(y);
  };

  const resetPointer = () => {
    pointerX.set(0.5);
    pointerY.set(0.5);
  };

  return (
    <div
      ref={stageRef}
      onPointerDown={updatePointer}
      onPointerMove={updatePointer}
      onPointerUp={resetPointer}
      onPointerCancel={resetPointer}
      onPointerLeave={resetPointer}
      className="spatial-stage relative py-2"
    >
      <motion.div
        style={spatial3D ? { rotateX, rotateY } : { rotateX: 0, rotateY: 0 }}
        transition={{ type: "spring", stiffness: 200, damping: 24 }}
        className={`spatial-preserve relative rounded-2xl liquid-glass-elevated overflow-hidden p-4 sm:p-6 lg:p-7 ${className}`}
      >
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-2xl opacity-75"
          style={{ background: glareBg }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-20 h-64 w-64 rounded-full bg-[#E32636]/18 blur-3xl animate-ambient-drift"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -left-16 h-64 w-64 rounded-full bg-white/[0.06] blur-3xl animate-ambient-drift-alt"
        />
        <div className="relative z-10">{children}</div>
      </motion.div>
    </div>
  );
}

export function SpatialTiltBox({
  className = "",
  surfaceClassName = "",
  contentClassName = "",
  maxTilt = 6,
  elevated = false,
  ambient = false,
  immediate = false,
  delay = 0,
  children,
}: {
  className?: string;
  surfaceClassName?: string;
  contentClassName?: string;
  maxTilt?: number;
  elevated?: boolean;
  ambient?: boolean;
  immediate?: boolean;
  delay?: number;
  children: React.ReactNode;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const sx = useSpring(px, { stiffness: 200, damping: 24, mass: 0.45 });
  const sy = useSpring(py, { stiffness: 200, damping: 24, mass: 0.45 });

  const rotateY = useTransform(sx, [0, 1], [-maxTilt, maxTilt]);
  const rotateX = useTransform(sy, [0, 1], [maxTilt, -maxTilt]);
  const glareX = useTransform(sx, [0, 1], ["0%", "100%"]);
  const glareY = useTransform(sy, [0, 1], ["0%", "100%"]);
  const glareBg = useMotionTemplate`radial-gradient(380px circle at ${glareX} ${glareY}, rgba(255,255,255,0.14), transparent 64%)`;

  const updatePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!boxRef.current) return;
    const rect = boxRef.current.getBoundingClientRect();
    px.set(Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)));
    py.set(Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)));
  };

  const resetPointer = () => {
    px.set(0.5);
    py.set(0.5);
  };

  return (
    <div
      ref={boxRef}
      onPointerDown={updatePointer}
      onPointerMove={updatePointer}
      onPointerUp={resetPointer}
      onPointerCancel={resetPointer}
      onPointerLeave={resetPointer}
      className={`spatial-stage ${className}`}
    >
      <motion.div
        style={{ rotateX, rotateY }}
        initial={{ opacity: 0, y: immediate ? 16 : 18 }}
        animate={immediate ? { opacity: 1, y: 0 } : undefined}
        whileInView={immediate ? undefined : { opacity: 1, y: 0 }}
        viewport={immediate ? undefined : { once: true, amount: "some" }}
        transition={{ duration: 0.5, delay, ease: [0.16, 1, 0.3, 1] }}
        whileHover={{ y: -3, transition: { duration: 0.18 } }}
        whileTap={{ scale: 0.985, transition: { duration: 0.12 } }}
        className={`spatial-preserve relative h-full w-full overflow-hidden glass-sheen ${
          elevated ? "liquid-glass-elevated rounded-2xl sm:rounded-3xl" : "liquid-glass rounded-2xl"
        } ${surfaceClassName}`}
      >
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-85"
          style={{ background: glareBg }}
        />
        {ambient ? (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 -right-16 h-48 w-48 rounded-full bg-[#E32636]/18 blur-3xl animate-ambient-drift"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-20 -left-16 h-48 w-48 rounded-full bg-white/[0.06] blur-3xl animate-ambient-drift-alt"
            />
          </>
        ) : null}
        <div className={`relative z-10 h-full w-full ${contentClassName}`}>{children}</div>
      </motion.div>
    </div>
  );
}

