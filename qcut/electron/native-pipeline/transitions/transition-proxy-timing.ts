interface TransitionSourceTiming {
	playbackRate?: number;
	speedKeyframes?: readonly unknown[];
	freezeFrameDuration?: number;
}

export function supportsProxySourceTiming({
	element,
}: {
	element: TransitionSourceTiming;
}): boolean {
	return (
		(element.speedKeyframes?.length ?? 0) === 0 &&
		(element.freezeFrameDuration ?? 0) <= 0
	);
}

export function supportsTransitionProxyWindow({
	fromElement,
	toElement,
	frames,
}: {
	fromElement: TransitionSourceTiming;
	toElement: TransitionSourceTiming;
	frames: number;
}): boolean {
	// The incoming clip owns the odd frame. Each half needs a full source frame.
	return (
		frames >= 2 &&
		supportsProxySourceTiming({ element: fromElement }) &&
		supportsProxySourceTiming({ element: toElement }) &&
		Math.floor(frames / 2) * (fromElement.playbackRate ?? 1) >= 1 &&
		Math.ceil(frames / 2) * (toElement.playbackRate ?? 1) >= 1
	);
}
