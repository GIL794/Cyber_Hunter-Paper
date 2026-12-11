export const missionWorldPositions: Record<number, [number, number, number]> = {
    1: [0, 0, -36],
    2: [36, 0, -16],
    3: [18, 0, 34],
    4: [44, 0, 22],
    5: [-28, 0, 24],
};

export function getMissionWorldPosition(missionId: number): [number, number, number] {
    return missionWorldPositions[missionId] ?? missionWorldPositions[1];
}
