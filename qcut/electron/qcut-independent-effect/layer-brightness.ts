export function brightnessUniform({ level }: { level: number }) {
	if (level <= 0) return level;
	return level <= 0.7 ? 0.3 * level : 0.6333 * level - 0.2333;
}
