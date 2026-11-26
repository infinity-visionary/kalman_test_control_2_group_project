export interface BallisticExactParams {
  dt: number;
  N: number;
  g: number;
  q: number;
  sigmaR: number;
  seed: number;
}

export interface BallisticStep {
  k: number;
  t: number;
  trueH: number;
  trueV: number;
  z: number;
  estH: number;
  estV: number;
  errH: number; // estH - trueH (signed error, matching Graph 2)
  sigmaH: number;
  sigmaV: number;
  k1: number; // K(1) Altitude gain
  k2: number; // K(2) Velocity gain
}

export interface BallisticSimulationResult {
  params: BallisticExactParams;
  steps: BallisticStep[];
  metrics: {
    rmseMeas: number;
    rmseKalman: number;
    rmseVel: number;
    noiseReductionPct: number;
  };
}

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

export function runBallisticExactSimulation(
  params: BallisticExactParams
): BallisticSimulationResult {
  const { dt, N, g, q, sigmaR, seed } = params;
  const randn = createGaussianGenerator(seed);

  // State-Space Matrices: x = [altitude; vz]
  const F = [
    [1, dt],
    [0, 1],
  ];
  const B = [0.5 * dt * dt, dt];
  const u = -g;
  const H = [1, 0];

  const dt2 = dt * dt;
  const dt3 = dt2 * dt;
  const dt4 = dt3 * dt;
  const Q = [
    [0.25 * dt4 * q, 0.5 * dt3 * q],
    [0.5 * dt3 * q, dt2 * q],
  ];
  const R = sigmaR * sigmaR;

  // Ground truth trajectory & measurements
  const xTrueH: number[] = new Array(N).fill(0);
  const xTrueV: number[] = new Array(N).fill(0);
  const zArr: number[] = new Array(N).fill(0);

  xTrueH[0] = 120;
  xTrueV[0] = 15;
  zArr[0] = H[0] * xTrueH[0] + sigmaR * randn();

  for (let k = 1; k < N; k++) {
    const wAccel = Math.sqrt(q) * randn();
    const hNext = xTrueH[k - 1] + xTrueV[k - 1] * dt + 0.5 * (u + wAccel) * dt2;
    const vNext = xTrueV[k - 1] + (u + wAccel) * dt;
    if (hNext <= 0) {
      xTrueH[k] = 0;
      xTrueV[k] = -0.65 * vNext; // Ground bounce restitution
    } else {
      xTrueH[k] = hNext;
      xTrueV[k] = vNext;
    }
    zArr[k] = H[0] * xTrueH[k] + sigmaR * randn();
  }

  // Kalman Filter initialization
  let xHat = [115, 10];
  let P = [
    [25, 0],
    [0, 10],
  ];

  const steps: BallisticStep[] = [];
  let sumSqKalman = 0;
  let sumSqMeas = 0;
  let sumSqVel = 0;

  for (let k = 0; k < N; k++) {
    // Predict
    const xPred = [
      F[0][0] * xHat[0] + F[0][1] * xHat[1] + B[0] * u,
      F[1][0] * xHat[0] + F[1][1] * xHat[1] + B[1] * u,
    ];

    // P_pred = F * P * F' + Q
    const FP = [
      [F[0][0] * P[0][0] + F[0][1] * P[1][0], F[0][0] * P[0][1] + F[0][1] * P[1][1]],
      [F[1][0] * P[0][0] + F[1][1] * P[1][0], F[1][0] * P[0][1] + F[1][1] * P[1][1]],
    ];
    const PPred = [
      [FP[0][0] * F[0][0] + FP[0][1] * F[0][1] + Q[0][0], FP[0][0] * F[1][0] + FP[0][1] * F[1][1] + Q[0][1]],
      [FP[1][0] * F[0][0] + FP[1][1] * F[0][1] + Q[1][0], FP[1][0] * F[1][0] + FP[1][1] * F[1][1] + Q[1][1]],
    ];

    // Update
    const yInnov = zArr[k] - (H[0] * xPred[0] + H[1] * xPred[1]);
    const S = PPred[0][0] + R;
    const K0 = PPred[0][0] / S;
    const K1 = PPred[1][0] / S;

    xHat = [xPred[0] + K0 * yInnov, xPred[1] + K1 * yInnov];

    // Joseph-form covariance update: P = (I - K*H)*P_pred*(I - K*H)' + K*R*K'
    const a00 = 1 - K0;
    const a01 = 0;
    const a10 = -K1;
    const a11 = 1;

    const AP = [
      [a00 * PPred[0][0] + a01 * PPred[1][0], a00 * PPred[0][1] + a01 * PPred[1][1]],
      [a10 * PPred[0][0] + a11 * PPred[1][0], a10 * PPred[0][1] + a11 * PPred[1][1]],
    ];

    P = [
      [AP[0][0] * a00 + AP[0][1] * a01 + K0 * R * K0, AP[0][0] * a10 + AP[0][1] * a11 + K0 * R * K1],
      [AP[1][0] * a00 + AP[1][1] * a01 + K1 * R * K0, AP[1][0] * a10 + AP[1][1] * a11 + K1 * R * K1],
    ];

    const sigmaH = Math.sqrt(Math.max(0, P[0][0]));
    const sigmaV = Math.sqrt(Math.max(0, P[1][1]));
    const errH = xHat[0] - xTrueH[k];
    const errMeas = zArr[k] - xTrueH[k];
    const errVel = xHat[1] - xTrueV[k];

    sumSqKalman += errH * errH;
    sumSqMeas += errMeas * errMeas;
    sumSqVel += errVel * errVel;

    steps.push({
      k,
      t: k * dt,
      trueH: xTrueH[k],
      trueV: xTrueV[k],
      z: zArr[k],
      estH: xHat[0],
      estV: xHat[1],
      errH,
      sigmaH,
      sigmaV,
      k1: K0,
      k2: K1,
    });
  }

  const rmseKalman = Math.sqrt(sumSqKalman / N);
  const rmseMeas = Math.sqrt(sumSqMeas / N);
  const rmseVel = Math.sqrt(sumSqVel / N);

  return {
    params,
    steps,
    metrics: {
      rmseMeas,
      rmseKalman,
      rmseVel,
      noiseReductionPct: rmseMeas > 0 ? ((rmseMeas - rmseKalman) / rmseMeas) * 100 : 0,
    },
  };
}

export function generateBallisticExactMatlabCode(params: BallisticExactParams): string {
  return `%% 1D Ballistic Altitude & Velocity Estimation using Discrete Kalman Filter
% Generated for MATLAB (No extra toolboxes required)
clear; clc; close all;
rng(${params.seed}, 'twister');

%% 1. Simulation Parameters
dt = ${params.dt.toFixed(3)};               % Sampling interval (s)
N  = ${params.N};                  % Total discrete time steps
t  = (0:N-1) * dt;        % Time vector (s)
g  = ${params.g.toFixed(2)};                % Gravitational acceleration (m/s^2)
q  = ${params.q};                  % Process noise intensity
sigma_r = ${params.sigmaR};             % Altimeter measurement noise std dev (m)

%% 2. State-Space Model Matrices: x = [altitude; vz]
F = [1, dt;
     0, 1];               % State transition matrix
B = [0.5*dt^2; dt];       % Control input matrix
u = -g;                   % Known downward acceleration
H = [1, 0];               % Measurement matrix (altitude only)

Q = q * [0.25*dt^4, 0.5*dt^3;
         0.5*dt^3,  dt^2]; % Process noise covariance
R = sigma_r^2;             % Measurement noise covariance

%% 3. Generate Ground Truth & Noisy Altimeter Measurements
x_true = zeros(2, N);
x_true(:, 1) = [120; 15]; % Initial height 120 m, upward velocity 15 m/s
z = zeros(1, N);
z(1) = H * x_true(:, 1) + sigma_r * randn;

for k = 2:N
    w_accel = sqrt(q) * randn;
    h_next = x_true(1, k-1) + x_true(2, k-1)*dt + 0.5*(u + w_accel)*dt^2;
    v_next = x_true(2, k-1) + (u + w_accel)*dt;
    if h_next <= 0
        x_true(:, k) = [0; -0.65 * v_next]; % Ground bounce restitution
    else
        x_true(:, k) = [h_next; v_next];
    end
    z(k) = H * x_true(:, k) + sigma_r * randn;
end

%% 4. Kalman Filter Initialization & Recursive Loop
x_hat = [115; 10];        % Initial state estimate
P = diag([25, 10]);       % Initial error covariance

x_est_hist = zeros(2, N);
sigma_h    = zeros(1, N);
sigma_v    = zeros(1, N);
K_hist     = zeros(2, N);

for k = 1:N
    % Predict Step
    x_pred = F * x_hat + B * u;
    P_pred = F * P * F' + Q;

    % Update Step
    y_innov = z(k) - H * x_pred;
    S = H * P_pred * H' + R;
    K = (P_pred * H') / S;
    x_hat = x_pred + K * y_innov;
    I_KH = eye(2) - K * H;
    P = I_KH * P_pred * I_KH' + K * R * K';

    % Store telemetry
    x_est_hist(:, k) = x_hat;
    sigma_h(k) = sqrt(P(1, 1));
    sigma_v(k) = sqrt(P(2, 2));
    K_hist(:, k) = K;
end

%% 5. Quantitative Performance Metrics
rmse_kalman = sqrt(mean((x_est_hist(1, :) - x_true(1, :)).^2));
rmse_meas   = sqrt(mean((z - x_true(1, :)).^2));
rmse_vel    = sqrt(mean((x_est_hist(2, :) - x_true(2, :)).^2));

fprintf('Raw Altimeter RMSE  : %.4f m\\n', rmse_meas);
fprintf('Kalman Altitude RMSE: %.4f m (%.1f%% reduction)\\n', ...
    rmse_kalman, 100*(rmse_meas - rmse_kalman)/rmse_meas);
fprintf('Kalman Velocity RMSE: %.4f m/s\\n', rmse_vel);

%% 6. Separate Graphs for Each Parameter

% --- Graph 1: Altitude Estimation ---
figure('Color', 'w', 'Name', '1. Altitude Estimation');
plot(t, x_true(1, :), 'g-', 'LineWidth', 1.8); hold on;
plot(t, z, 'o', 'Color', [0.85 0.47 0.02], 'MarkerSize', 4);
plot(t, x_est_hist(1, :), 'b-', 'LineWidth', 1.8);
fill([t, fliplr(t)], [x_est_hist(1,:)+2*sigma_h, fliplr(x_est_hist(1,:)-2*sigma_h)], ...
    'b', 'FaceAlpha', 0.12, 'EdgeColor', 'none');
grid on; xlabel('Time (s)'); ylabel('Altitude (m)');
title('Graph 1: Altitude Estimation with 95% Confidence Band');
legend('True Altitude', 'Noisy Measurement', 'Kalman Estimate', '2\\sigma Bound', 'Location', 'best');

% --- Graph 2: Altitude Estimation Error ---
figure('Color', 'w', 'Name', '2. Altitude Error');
plot(t, x_est_hist(1, :) - x_true(1, :), 'b-', 'LineWidth', 1.5); hold on;
plot(t, 2*sigma_h, 'r--', 'LineWidth', 1.2);
plot(t, -2*sigma_h, 'r--', 'LineWidth', 1.2);
grid on; xlabel('Time (s)'); ylabel('Altitude Error (m)');
title('Graph 2: Altitude Estimation Error vs \\pm2\\sigma Bounds');
legend('Altitude Error', '+2\\sigma Bound', '-2\\sigma Bound', 'Location', 'best');

% --- Graph 3: Velocity Estimation (Unmeasured State) ---
figure('Color', 'w', 'Name', '3. Velocity Estimation');
plot(t, x_true(2, :), 'g-', 'LineWidth', 1.8); hold on;
plot(t, x_est_hist(2, :), 'm-', 'LineWidth', 1.8);
fill([t, fliplr(t)], [x_est_hist(2,:)+2*sigma_v, fliplr(x_est_hist(2,:)-2*sigma_v)], ...
    'm', 'FaceAlpha', 0.12, 'EdgeColor', 'none');
grid on; xlabel('Time (s)'); ylabel('Velocity (m/s)');
title('Graph 3: Velocity Estimation (Inferred without Velocity Sensor)');
legend('True Velocity', 'Kalman Velocity Estimate', '2\\sigma Bound', 'Location', 'best');

% --- Graph 4: Kalman Gain Convergence ---
figure('Color', 'w', 'Name', '4. Kalman Gain');
plot(t, K_hist(1, :), 'b-', 'LineWidth', 1.6); hold on;
plot(t, K_hist(2, :), 'r-', 'LineWidth', 1.6);
grid on; xlabel('Time (s)'); ylabel('Kalman Gain (K)');
title('Graph 4: Kalman Gain Convergence Over Time');
legend('K_1 (Altitude Gain)', 'K_2 (Velocity Gain)', 'Location', 'best');

%% 7. Combined Dashboard (All Graphs in One Figure)
figure('Color', 'w', 'Name', 'Complete Kalman Filter Summary', 'Position', [100, 100, 1100, 750]);

subplot(2, 2, 1);
plot(t, x_true(1, :), 'g-', 'LineWidth', 1.8); hold on;
plot(t, z, 'o', 'Color', [0.85 0.47 0.02], 'MarkerSize', 4);
plot(t, x_est_hist(1, :), 'b-', 'LineWidth', 1.8);
fill([t, fliplr(t)], [x_est_hist(1,:)+2*sigma_h, fliplr(x_est_hist(1,:)-2*sigma_h)], ...
    'b', 'FaceAlpha', 0.12, 'EdgeColor', 'none');
grid on; xlabel('Time (s)'); ylabel('Altitude (m)');
title('1. Altitude Estimation');
legend('True', 'Measured', 'Kalman', '2\\sigma', 'Location', 'best');

subplot(2, 2, 2);
plot(t, x_est_hist(1, :) - x_true(1, :), 'b-', 'LineWidth', 1.5); hold on;
plot(t, 2*sigma_h, 'r--'); plot(t, -2*sigma_h, 'r--');
grid on; xlabel('Time (s)'); ylabel('Error (m)');
title('2. Altitude Error vs \\pm2\\sigma');
legend('Error', '\\pm2\\sigma', 'Location', 'best');

subplot(2, 2, 3);
plot(t, x_true(2, :), 'g-', 'LineWidth', 1.8); hold on;
plot(t, x_est_hist(2, :), 'm-', 'LineWidth', 1.8);
fill([t, fliplr(t)], [x_est_hist(2,:)+2*sigma_v, fliplr(x_est_hist(2,:)-2*sigma_v)], ...
    'm', 'FaceAlpha', 0.12, 'EdgeColor', 'none');
grid on; xlabel('Time (s)'); ylabel('Velocity (m/s)');
title('3. Velocity Estimation');
legend('True', 'Kalman', '2\\sigma', 'Location', 'best');

subplot(2, 2, 4);
plot(t, K_hist(1, :), 'b-', 'LineWidth', 1.6); hold on;
plot(t, K_hist(2, :), 'r-', 'LineWidth', 1.6);
grid on; xlabel('Time (s)'); ylabel('Gain');
title('4. Kalman Gain Convergence');
legend('K_1 (Alt)', 'K_2 (Vel)', 'Location', 'best');`;
}
