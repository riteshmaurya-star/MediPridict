import random

STATES = [
    "Baseline Observation",
    "Low Anomaly Signal",
    "Moderate Marker Drift",
    "Elevated Risk Pattern",
    "High Priority Review",
    "Resolved / Stable State",
]

ACTIONS = [
    "Routine Monitoring",
    "Request Biomarker Panel",
    "Schedule Secondary Screening",
    "Escalate Specialist Review",
]


def run_q_learning(episodes: int = 150, learning_rate: float = 0.15, discount_factor: float = 0.9, epsilon_decay: float = 0.97, seed: int = 42):
    rng = random.Random(seed)
    Q = [[0.0 for _ in ACTIONS] for _ in STATES]
    epsilon = 0.9
    episode_metrics = []
    rewards = []

    for ep in range(1, episodes + 1):
        state = rng.randint(0, 4)
        total_reward = 0.0
        steps = 0

        for _ in range(15):
            steps += 1
            if rng.random() < epsilon:
                action = rng.randint(0, len(ACTIONS) - 1)
            else:
                action = max(range(len(ACTIONS)), key=lambda a: Q[state][a])

            optimal_action = min(3, state)
            diff = abs(action - optimal_action)
            if diff == 0:
                reward = 10.0
                next_state = 5 if rng.random() < 0.78 else max(0, state - 1)
            elif diff == 1:
                reward = 2.0
                next_state = 5 if rng.random() < 0.45 else min(4, state)
            else:
                reward = -10.0 if action < optimal_action else -5.0
                next_state = min(4, state + 1) if action < optimal_action else state

            done = next_state == 5
            total_reward += reward
            max_next = 0.0 if done else max(Q[next_state])
            Q[state][action] += learning_rate * (reward + discount_factor * max_next - Q[state][action])
            state = next_state
            if done:
                break

        rewards.append(total_reward)
        moving_avg = sum(rewards[-10:]) / len(rewards[-10:])
        episode_metrics.append(
            {
                "episode": ep,
                "totalReward": round(total_reward, 2),
                "movingAverageReward": round(moving_avg, 2),
                "epsilon": round(epsilon, 3),
                "stepsToTerminal": steps,
            }
        )
        epsilon = max(0.05, epsilon * epsilon_decay)

    return {
        "states": STATES[:5],
        "actions": ACTIONS,
        "episodeMetrics": episode_metrics,
        "qTable": [
            {
                "stateId": idx,
                "stateName": STATES[idx],
                "qValues": [round(v, 3) for v in Q[idx]],
                "bestAction": ACTIONS[max(range(len(ACTIONS)), key=lambda a: Q[idx][a])],
            }
            for idx in range(5)
        ],
    }
