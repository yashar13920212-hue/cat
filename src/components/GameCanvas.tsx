import React, { useEffect, useImperativeHandle, useRef } from 'react';
import { ARENA_H, ARENA_W } from '../engine/constants';
import { renderGameWorld } from '../engine/renderer';
import { GameSimulation } from '../engine/simulation';
import { Difficulty, GameState, HudSnapshot } from '../types/game';
import { soundEngine } from '../utils/sound';

export interface GameCanvasHandle {
  resetGame: (difficulty: Difficulty, initialLives: number) => void;
  setLives: (lives: number) => void;
  triggerDash: () => void;
}

interface GameCanvasProps {
  gameState: GameState;
  difficulty: Difficulty;
  onHudUpdate: (hud: HudSnapshot) => void;
  onGameOver: (finalHud: HudSnapshot) => void;
  onTogglePause: () => void;
  canvasRefHandle: React.RefObject<GameCanvasHandle | null>;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({
  gameState,
  difficulty,
  onHudUpdate,
  onGameOver,
  onTogglePause,
  canvasRefHandle,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<GameSimulation>(new GameSimulation(difficulty));
  const keysRef = useRef<Set<string>>(new Set());
  const gameStateRef = useRef<GameState>(gameState);
  const onHudUpdateRef = useRef(onHudUpdate);
  const onGameOverRef = useRef(onGameOver);
  const onTogglePauseRef = useRef(onTogglePause);
  const lastTapTimeRef = useRef<number>(0);

  gameStateRef.current = gameState;
  onHudUpdateRef.current = onHudUpdate;
  onGameOverRef.current = onGameOver;
  onTogglePauseRef.current = onTogglePause;

  const getInputDirection = (): { x: number; y: number } => {
    const keys = keysRef.current;
    let x = 0;
    let y = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) x -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) x += 1;
    if (keys.has('ArrowUp') || keys.has('KeyW')) y -= 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) y += 1;
    return { x, y };
  };

  useImperativeHandle(
    canvasRefHandle,
    () => ({
      resetGame: (nextDiff: Difficulty, initialLives: number) => {
        simRef.current.reset(nextDiff, initialLives);
        keysRef.current.clear();
        onHudUpdateRef.current(simRef.current.getHudSnapshot());
      },
      setLives: (nextLives: number) => {
        simRef.current.lives = Math.max(0, Math.min(3, nextLives));
        onHudUpdateRef.current(simRef.current.getHudSnapshot());
      },
      triggerDash: () => {
        if (gameStateRef.current !== 'PLAYING') return;
        soundEngine.unlock();
        const dir = getInputDirection();
        simRef.current.triggerDash(dir.x, dir.y);
      },
    }),
    []
  );

  // Keyboard bindings (using e.code so Persian keyboard layout also works seamlessly)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)
      ) {
        if (gameStateRef.current === 'PLAYING' || gameStateRef.current === 'PAUSED') {
          e.preventDefault();
        }
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (gameStateRef.current === 'PLAYING' || gameStateRef.current === 'PAUSED') {
          onTogglePauseRef.current();
          return;
        }
      }

      if (gameStateRef.current !== 'PLAYING') return;

      soundEngine.unlock();
      keysRef.current.add(e.code);

      if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        const dir = getInputDirection();
        simRef.current.triggerDash(dir.x, dir.y);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const handleBlur = () => {
      keysRef.current.clear();
      simRef.current.pointerTarget.active = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  // Main 60fps simulation & render loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let hudAccumulator = 0;

    const frame = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      const canvas = canvasRef.current;
      const sim = simRef.current;

      if (gameStateRef.current === 'PLAYING') {
        const dir = getInputDirection();
        const { gameOver, immediateSync } = sim.step(dt, dir);

        hudAccumulator += dt;
        if (hudAccumulator >= 0.08 || immediateSync || gameOver) {
          hudAccumulator = 0;
          const snapshot = sim.getHudSnapshot();
          onHudUpdateRef.current(snapshot);
          if (gameOver) {
            onGameOverRef.current(snapshot);
          }
        }
      } else if (gameStateRef.current === 'TITLE_MENU') {
        // Gentle idle courtyard animation on title screen
        sim.time += dt;
        sim.cat.tailPhase += dt * 4;
        for (const m of sim.mice) {
          m.stepPhase += dt * 8;
        }
      }

      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const targetW = ARENA_W * dpr;
        const targetH = ARENA_H * dpr;
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          renderGameWorld(ctx, sim.getRenderWorld());
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const toArenaCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: ARENA_W / 2, y: ARENA_H / 2 };
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(rect.width, 1)) * ARENA_W;
    const y = ((clientY - rect.top) / Math.max(rect.height, 1)) * ARENA_H;
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (gameStateRef.current !== 'PLAYING') return;
    soundEngine.unlock();

    if (e.button === 2) {
      // Right-click triggers dash toward cursor
      const pt = toArenaCoords(e.clientX, e.clientY);
      const dx = pt.x - simRef.current.cat.x;
      const dy = pt.y - simRef.current.cat.y;
      simRef.current.triggerDash(dx, dy);
      return;
    }

    const now = performance.now();
    if (now - lastTapTimeRef.current < 260) {
      const pt = toArenaCoords(e.clientX, e.clientY);
      const dx = pt.x - simRef.current.cat.x;
      const dy = pt.y - simRef.current.cat.y;
      simRef.current.triggerDash(dx, dy);
    }
    lastTapTimeRef.current = now;

    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toArenaCoords(e.clientX, e.clientY);
    simRef.current.pointerTarget = { x: pt.x, y: pt.y, active: true };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!simRef.current.pointerTarget.active || gameStateRef.current !== 'PLAYING') return;
    const pt = toArenaCoords(e.clientX, e.clientY);
    simRef.current.pointerTarget.x = pt.x;
    simRef.current.pointerTarget.y = pt.y;
  };

  const handlePointerUp = () => {
    simRef.current.pointerTarget.active = false;
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="زمین بازی گربه و موش"
      className="block w-full h-auto max-h-full aspect-[1040/620] rounded-xl border border-[#495B48] shadow-2xl touch-none select-none cursor-crosshair bg-[#2E4730]"
    />
  );
};
