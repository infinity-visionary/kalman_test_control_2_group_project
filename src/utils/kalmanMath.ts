import { CovarianceEllipse, KalmanStep, ScenarioId, SimulationParams, SimulationResult } from '../types/kalman';

// Deterministic Mulberry32 PRNG + Box-Muller Gaussian sampler
function createGaussianGenerator(seed: number) {
  let state = seed >>> 0;
  const randUniform = () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return () => {
    const u1 = Math.max(1e-12, randUniform());
    const u2 = randUniform();
    return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  };
}

// Matrix operations
function matMul(A: number[][], B: number[][]): number[][] {
  const rows = A.length;
  const cols = B[0].length;
  const inner = B.length;
  const C: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0));
  for (let i = 0; i < rows; i++) {
    for (let k = 0; k < inner; k++) {
      const aik = A[i][k];
      if (aik === 0) continue;
      for (let j = 0; j < cols; j++) {
        C[i][j] += aik * B[k][j];
      }
    }
  }
  return C;
}

function matVecMul(A: number[][], v: number[]): number[] {
  return A.map((row) => row.reduce((acc, val, j) => acc + val * v[j], 0));
}

function transpose(A: number[][]): number[][] {
  const rows = A.length;
  const cols = A[0].length;
  const T: number[][] = Array.from({ length: cols }, () => Array(rows).fill(0));
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      T[j][i] = A[i][j];
    }
  }
  return T;
}

function matAdd(A: number[][], B: number[][]): number[][] {
  return A.map((row, i) => row.map((val, j) => val + B[i][j]));
}

function matSub(A: number[][], B: number[][]): number[][] {
  return A.map((row, i) => row.map((val, j) => val - B[i][j]));
}

function identity(n: number): number[][] {
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (__, j) => (i === j ? 1 : 0))
  );
}

// Invert 1x1 or 2x2 matrix (measurement dimension m <= 2)
function invertSmallMatrix(S: number[][]): number[][] {
  if (S.length === 1) {
    return [[1 / Math.max(1e-12, S[0][0])]];
  }
  const a = S[0][0];
  const b = S[0][1];
  const c = S[1][0];
  const d = S[1][1];
  const det = a * d - b * c;
  const safeDet = Math.abs(det) < 1e-12 ? (det >= 0 ? 1e-12 : -1e-12) : det;
  return [
    [d / safeDet, -b / safeDet],
    [-c / safeDet, a / safeDet],
  ];
}

// 2D 95% confidence ellipse from 2x2 position covariance submatrix
// Chi-square 2 DOF at 95% = 5.991 -> scale = sqrt(5.991) ≈ 2.4477
function computeCovarianceEllipse(cx: number, cy: number, pxx: number, pxy: number, pyy: number): CovarianceEllipse {
  const trace = pxx + pyy;
  const diff = pxx - pyy;
  const disc = Math.sqrt(Math.max(0, diff * diff + 4 * pxy * pxy));
  const lambda1 = Math.max(1e-9, 0.5 * (trace + disc));
  const lambda2 = Math.max(1e-9, 0.5 * (trace - disc));
  const scale95 = 2.44774683;
  const angleRad = 0.5 * Math.atan2(2 * pxy, diff);

  return {
    cx,
    cy,
    rx: scale95 * Math.sqrt(lambda1),
    ry: scale95 * Math.sqrt(lambda2),
    angleDeg: (angleRad * 180) / Math.PI,
  };
}

export const SCENARIO_META: Record<
  ScenarioId,
  {
    title: string;
    shortTitle: string;
    description: string;
    stateDescription: string;
    xAxisLabel: string;
    yAxisLabel: string;
    defaultDt: number;
    defaultQ: number;
    defaultR: number;
  }
> = {
  cv_2d: {
    title: '2D Constant Velocity Radar Tracking',
    shortTitle: '2D Constant Velocity',
    description: 'Tracks an object moving in the X-Y plane with slight random acceleration disturbances using noisy radar position detections.',
    stateDescription: 'x = [px, vx, py, vy]ᵀ',
    xAxisLabel: 'East Position X (m)',
    yAxisLabel: 'North Position Y (m)',
    defaultDt: 0.1,
    defaultQ: 0.5,
    defaultR: 3.5,
  },
  turn_2d: {
    title: '2D Maneuvering Target (Curved Trajectory)',
    shortTitle: '2D Curved Maneuver',
    description: 'Demonstrates filter lag versus process noise (Q) tuning when a target executes a continuous coordinated S-turn maneuver.',
    stateDescription: 'x = [px, vx, py, vy]ᵀ',
    xAxisLabel: 'Cross-Range X (m)',
    yAxisLabel: 'Down-Range Y (m)',
    defaultDt: 0.1,
    defaultQ: 4.5,
    defaultR: 3.0,
  },
  ballistic_1d: {
    title: '1D Vertical Ballistic / Free-Fall Estimation',
    shortTitle: '1D Ballistic Drop',
    description: 'Estimates altitude and vertical velocity under gravity (g = 9.81 m/s²) using a known control input u = -g.',
    stateDescription: 'x = [altitude, vz]ᵀ',
    xAxisLabel: 'Time t (s)',
    yAxisLabel: 'Altitude h (m)',
    defaultDt: 0.1,
    defaultQ: 0.4,
    defaultR: 4.0,
  },
};

export function runKalmanSimulation(params: SimulationParams): SimulationResult {
  const { scenario, dt, numSteps, processNoiseQ: q, measurementNoiseR: sigmaR, seed } = params;
  const randn = createGaussianGenerator(seed);

  if (scenario === 'ballistic_1d') {
    // State: [h; vz]
    const F = [
      [1, dt],
      [0, 1],
    ];
    const B = [0.5 * dt * dt, dt];
    const u = -9.81; // Gravity m/s^2
    const H = [[1, 0]];
    const dt2 = dt * dt;
    const dt3 = dt2 * dt;
    const dt4 = dt3 * dt;
    const Q = [
      [0.25 * dt4 * q, 0.5 * dt3 * q],
      [0.5 * dt3 * q, dt2 * q],
    ];
    const R = [[sigmaR * sigmaR]];

    let xTrue = [120, 15]; // Initial height 120 m, upward velocity 15 m/s
    let xHat = [115, 10]; // Slight initial estimation offset
    let P = [
      [25, 0],
      [0, 10],
    ];

    const steps: KalmanStep[] = [];
    let sumSqKalman = 0;
    let sumSqMeas = 0;
    let sumSqVel = 0;
    let sumGain = 0;

    for (let k = 0; k < numSteps; k++) {
      const t = k * dt;

      if (k > 0) {
        // True state propagation with slight atmospheric drag disturbance
        const procAccel = randn() * Math.sqrt(q) * 0.35;
        const hNext = xTrue[0] + xTrue[1] * dt + 0.5 * (u + procAccel) * dt2;
        const vNext = xTrue[1] + (u + procAccel) * dt;
        // Bounce mildly if hitting ground just to keep visualization clean, or clamp
        if (hNext <= 0) {
          xTrue = [0, -0.65 * vNext];
        } else {
          xTrue = [hNext, vNext];
        }
      }

      // Noisy altimeter measurement
      const z = [xTrue[0] + randn() * sigmaR];

      // 1. Predict
      const xPred = [
        F[0][0] * xHat[0] + F[0][1] * xHat[1] + B[0] * u,
        F[1][0] * xHat[0] + F[1][1] * xHat[1] + B[1] * u,
      ];
      const PPred = matAdd(matMul(matMul(F, P), transpose(F)), Q);

      // 2. Update
      const yInnov = z[0] - (H[0][0] * xPred[0] + H[0][1] * xPred[1]);
      const S = matAdd(matMul(matMul(H, PPred), transpose(H)), R);
      const SInv = invertSmallMatrix(S);
      const K = matMul(matMul(PPred, transpose(H)), SInv);

      xHat = [xPred[0] + K[0][0] * yInnov, xPred[1] + K[1][0] * yInnov];
      const I = identity(2);
      const IminusKH = matSub(I, matMul(K, H));
      // Joseph stabilized covariance update
      P = matAdd(
        matMul(matMul(IminusKH, PPred), transpose(IminusKH)),
        matMul(matMul(K, R), transpose(K))
      );

      const posError = Math.abs(xHat[0] - xTrue[0]);
      const measError = Math.abs(z[0] - xTrue[0]);
      const velError = Math.abs(xHat[1] - xTrue[1]);

      sumSqKalman += posError * posError;
      sumSqMeas += measError * measError;
      sumSqVel += velError * velError;
      sumGain += K[0][0];

      const sigmaH = Math.sqrt(Math.max(0, P[0][0]));
      const sigmaV = Math.sqrt(Math.max(0, P[1][1]));

      steps.push({
        k,
        t,
        trueX: t,
        trueY: xTrue[0],
        trueVx: 1,
        trueVy: xTrue[1],
        measX: t,
        measY: z[0],
        predX: t,
        predY: xPred[0],
        estX: t,
        estY: xHat[0],
        estVx: 1,
        estVy: xHat[1],
        posError,
        measError,
        velError,
        sigmaX: dt * 0.25,
        sigmaY: sigmaH,
        sigmaVx: sigmaV,
        gainPos: K[0][0],
        gainVel: K[1][0],
        innovationNorm: Math.abs(yInnov),
        ellipse: {
          cx: t,
          cy: xHat[0],
          rx: dt * 0.35,
          ry: 1.96 * sigmaH,
          angleDeg: 0,
        },
        matrices: {
          xHat: [...xHat],
          P: P.map((r) => [...r]),
          K: K.map((r) => [...r]),
          P_pred: PPred.map((r) => [...r]),
        },
      });
    }

    const kalmanPosRmse = Math.sqrt(sumSqKalman / numSteps);
    const rawMeasRmse = Math.sqrt(sumSqMeas / numSteps);
    const velRmse = Math.sqrt(sumSqVel / numSteps);
    const lastP = steps[steps.length - 1].matrices.P;

    return {
      params,
      steps,
      F,
      H,
      Q,
      R,
      stateLabels: ['h (m)', 'vz (m/s)'],
      measurementLabels: ['z_h (m)'],
      metrics: {
        kalmanPosRmse,
        rawMeasRmse,
        noiseReductionPct: rawMeasRmse > 0 ? ((rawMeasRmse - kalmanPosRmse) / rawMeasRmse) * 100 : 0,
        velRmse,
        finalTraceP: lastP[0][0] + lastP[1][1],
        avgKalmanGainPos: sumGain / numSteps,
      },
    };
  }

  // 2D Constant Velocity & 2D Curved Maneuver share 4-state CV Kalman model:
  // State x = [px; vx; py; vy]
  const F = [
    [1, dt, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 1, dt],
    [0, 0, 0, 1],
  ];
  const H = [
    [1, 0, 0, 0],
    [0, 0, 1, 0],
  ];
  const dt2 = dt * dt;
  const dt3 = dt2 * dt;
  const dt4 = dt3 * dt;
  const Q = [
    [0.25 * dt4 * q, 0.5 * dt3 * q, 0, 0],
    [0.5 * dt3 * q, dt2 * q, 0, 0],
    [0, 0, 0.25 * dt4 * q, 0.5 * dt3 * q],
    [0, 0, 0.5 * dt3 * q, dt2 * q],
  ];
  const R = [
    [sigmaR * sigmaR, 0],
    [0, sigmaR * sigmaR],
  ];

  // Initial ground truth
  let xTrue = scenario === 'turn_2d' ? [0, 14, 0, 2] : [0, 11, 5, 6];
  // Initial estimate starts with realistic initial uncertainty
  let xHat = [xTrue[0] - 2.5, xTrue[1] * 0.7, xTrue[2] + 2.5, xTrue[3] * 0.7];
  let P = [
    [20, 0, 0, 0],
    [0, 10, 0, 0],
    [0, 0, 20, 0],
    [0, 0, 0, 10],
  ];

  const steps: KalmanStep[] = [];
  let sumSqKalman = 0;
  let sumSqMeas = 0;
  let sumSqVel = 0;
  let sumGain = 0;

  for (let k = 0; k < numSteps; k++) {
    const t = k * dt;

    if (k > 0) {
      if (scenario === 'turn_2d') {
        // Coordinated S-turn ground truth
        const omega = t < (numSteps * dt) / 2 ? 0.35 : -0.35;
        const speed = Math.hypot(xTrue[1], xTrue[3]);
        const heading = Math.atan2(xTrue[3], xTrue[1]) + omega * dt + randn() * 0.015;
        const vxNext = speed * Math.cos(heading);
        const vyNext = speed * Math.sin(heading);
        xTrue = [
          xTrue[0] + 0.5 * (xTrue[1] + vxNext) * dt,
          vxNext,
          xTrue[2] + 0.5 * (xTrue[3] + vyNext) * dt,
          vyNext,
        ];
      } else {
        // 2D Constant velocity with mild random acceleration disturbances
        const ax = randn() * Math.sqrt(q) * 0.45;
        const ay = randn() * Math.sqrt(q) * 0.45;
        xTrue = [
          xTrue[0] + xTrue[1] * dt + 0.5 * ax * dt2,
          xTrue[1] + ax * dt,
          xTrue[2] + xTrue[3] * dt + 0.5 * ay * dt2,
          xTrue[3] + ay * dt,
        ];
      }
    }

    // Noisy 2D radar/GPS measurement z_k = [px_meas, py_meas]
    const z = [xTrue[0] + randn() * sigmaR, xTrue[2] + randn() * sigmaR];

    // 1. Predict step
    const xPred = matVecMul(F, xHat);
    const PPred = matAdd(matMul(matMul(F, P), transpose(F)), Q);

    // 2. Measurement update step
    const zPred = matVecMul(H, xPred);
    const innov = [z[0] - zPred[0], z[1] - zPred[1]];
    const S = matAdd(matMul(matMul(H, PPred), transpose(H)), R);
    const SInv = invertSmallMatrix(S);
    const K = matMul(matMul(PPred, transpose(H)), SInv);

    const KInnov = matVecMul(K, innov);
    xHat = xPred.map((val, idx) => val + KInnov[idx]);

    const I = identity(4);
    const IminusKH = matSub(I, matMul(K, H));
    P = matAdd(
      matMul(matMul(IminusKH, PPred), transpose(IminusKH)),
      matMul(matMul(K, R), transpose(K))
    );

    const posError = Math.hypot(xHat[0] - xTrue[0], xHat[2] - xTrue[2]);
    const measError = Math.hypot(z[0] - xTrue[0], z[1] - xTrue[2]);
    const velError = Math.hypot(xHat[1] - xTrue[1], xHat[3] - xTrue[3]);

    sumSqKalman += posError * posError;
    sumSqMeas += measError * measError;
    sumSqVel += velError * velError;
    sumGain += K[0][0];

    const ellipse = computeCovarianceEllipse(xHat[0], xHat[2], P[0][0], P[0][2], P[2][2]);

    steps.push({
      k,
      t,
      trueX: xTrue[0],
      trueY: xTrue[2],
      trueVx: xTrue[1],
      trueVy: xTrue[3],
      measX: z[0],
      measY: z[1],
      predX: xPred[0],
      predY: xPred[2],
      estX: xHat[0],
      estY: xHat[2],
      estVx: xHat[1],
      estVy: xHat[3],
      posError,
      measError,
      velError,
      sigmaX: Math.sqrt(Math.max(0, P[0][0])),
      sigmaY: Math.sqrt(Math.max(0, P[2][2])),
      sigmaVx: Math.sqrt(Math.max(0, P[1][1])),
      gainPos: K[0][0],
      gainVel: K[1][0],
      innovationNorm: Math.hypot(innov[0], innov[1]),
      ellipse,
      matrices: {
        xHat: [...xHat],
        P: P.map((r) => [...r]),
        K: K.map((r) => [...r]),
        P_pred: PPred.map((r) => [...r]),
      },
    });
  }

  const kalmanPosRmse = Math.sqrt(sumSqKalman / numSteps);
  const rawMeasRmse = Math.sqrt(sumSqMeas / numSteps);
  const velRmse = Math.sqrt(sumSqVel / numSteps);
  const lastP = steps[steps.length - 1].matrices.P;

  return {
    params,
    steps,
    F,
    H,
    Q,
    R,
    stateLabels: ['px (m)', 'vx (m/s)', 'py (m)', 'vy (m/s)'],
    measurementLabels: ['zx (m)', 'zy (m)'],
    metrics: {
      kalmanPosRmse,
      rawMeasRmse,
      noiseReductionPct: rawMeasRmse > 0 ? ((rawMeasRmse - kalmanPosRmse) / rawMeasRmse) * 100 : 0,
      velRmse,
      finalTraceP: lastP[0][0] + lastP[1][1] + lastP[2][2] + lastP[3][3],
      avgKalmanGainPos: sumGain / numSteps,
    },
  };
}
