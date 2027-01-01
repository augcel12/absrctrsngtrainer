class IncorrectDirections {
    findUnused(combinations, correctCoord) {
        let unused = [];
        let permutation = correctCoord.map(d => 0);
        let permutate = (i) => {
            if (i >= permutation.length) {
                if (!arraysEqual(permutation, correctCoord) && 
                    !arraysEqual(permutation, correctCoord.slice(0, 3).map(d => 0)) &&
                    combinations.findIndex(combo => arraysEqual(permutation, combo)) === -1) {
                    unused.push(permutation.slice());
                }
                return;
            }
            for (let direction of [-1, 0, 1]) {
                permutation[i] = direction;
                permutate(i+1);
            }
        }
        permutate(0);
        return unused;
    }

    createIncorrectConclusionCoords(usedCoords, correctCoord, diffCoord, hardModeDimensions) {
        let opposite = correctCoord.map(dir => -dir)
        let isUsingHardMode = hardModeDimensions && hardModeDimensions.length > 0;
        if (usedCoords.length <= 2) {
            return [opposite]; // Few premises == anything that isn't the opposite tends to be easy.
        } else if (usedCoords.length <= 3 && !isUsingHardMode && Math.random() < 0.5) {
            return [opposite];
        } else if (usedCoords.length <= 4 && !isUsingHardMode && Math.random() < 0.23) {
            return [opposite];
        }
        const dirCoords = removeDuplicateArrays(usedCoords);

        const dimensionPool = correctCoord.map((c, i) => i);
        let bannedDimensionShifts = new Set();
        for (const dimension of dimensionPool) {
            if (dirCoords.every(coord => coord[dimension] === 0)) {
                bannedDimensionShifts.add(dimension);
            }
        }

        const highest = diffCoord.map(x => Math.abs(x)).reduce((a, b) => Math.max(a, b));
        const allShiftedEqually = diffCoord.every(x => Math.abs(x) === highest);
        const shifts = allShiftedEqually ? [-1, 1] : [-2, -1, 1, 2];
        if (isUsingHardMode) {
            bannedDimensionShifts.add.apply(bannedDimensionShifts, dimensionPool.filter(d => !hardModeDimensions.some(h => h === d)));
        } else if (!allShiftedEqually) {
            bannedDimensionShifts.add.apply(bannedDimensionShifts, dimensionPool.filter(d => Math.abs(diffCoord[d]) === highest));
        }

        let combinations = [];
        for (const d of dimensionPool) {
            if (bannedDimensionShifts.has(d)) {
                continue;
            }

            for (const shift of shifts) {
                let newCombo = correctCoord.slice();
                newCombo[d] += shift;
                if (newCombo.some(d => Math.abs(d) > 1)) {
                    continue;
                }
                if (newCombo.slice(0, 3).every(d => d === 0)) {
                    continue;
                }
                combinations.push(newCombo);
                if (Math.abs(shift) == 1) {
                    combinations.push(newCombo);
                    combinations.push(newCombo);
                }
            }
        }

        let backupPool = this.findUnused(combinations, correctCoord);
        backupPool.push(opposite);
        backupPool.push(opposite);
        if (combinations.length !== 0 && !oneOutOf(11)) {
            return combinations;
        } else {
            return backupPool;
        }
    }

    // A wrong direction that is level on exactly `zeros` axes, as close to the right one as that allows:
    // fewest axes changed, and mostly the axis where the two terms are least far apart (the one that is
    // easy to lose track of). Null when nothing fits.
    chooseLevelled(usedCoords, correctCoord, diffCoord, zeros) {
        const moved = correctCoord.map((_, i) => usedCoords.some(c => c[i] !== 0));
        const options = [];
        const walk = (i, cur) => {
            if (i < correctCoord.length) { for (const v of [-1, 0, 1]) walk(i + 1, [...cur, v]); return; }
            if (cur.filter(v => v === 0).length !== zeros || cur.slice(0, 3).every(v => v === 0)) return;
            const changed = cur.map((v, d) => d).filter(d => cur[d] !== correctCoord[d]);
            if (!changed.length || changed.some(d => !moved[d])) return;
            const far = changed.reduce((a, d) => a + Math.abs(diffCoord[d]), 0);
            options.push({ cur, n: changed.length, w: 1 / (1 + far) ** 2 });
        };
        walk(0, []);
        if (!options.length) return null;
        const fewest = Math.min(...options.map(o => o.n));
        const close = options.filter(o => o.n === fewest);
        let r = Math.random() * close.reduce((a, o) => a + o.w, 0);
        for (const o of close) if ((r -= o.w) <= 0) return o.cur;
        return close[close.length - 1].cur;
    }

    chooseIncorrectCoord(usedCoords, correctCoord, diffCoord, hardModeDimensions) {
        const incorrectCoords = this.createIncorrectConclusionCoords(usedCoords, correctCoord, diffCoord, hardModeDimensions);
        const picked = pickRandomItems(incorrectCoords, 1).picked[0];
        return picked;
    }
}
