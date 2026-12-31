/** FFprobe reports display-matrix angles counterclockwise. Old rotate tags use the opposite sign. */
export interface VideoStreamOrientation {
	codec_type?: string;
	disposition?: { attached_pic?: number };
	side_data_list?: Array<{ rotation?: unknown }>;
	tags?: { rotate?: unknown };
}

/** An embedded cover is a video stream, but it isn't the timeline picture. */
export function primaryVideoStream<T extends VideoStreamOrientation>({
	streams,
}: {
	streams: T[];
}): T | undefined {
	return streams.find(
		(stream) =>
			stream.codec_type === "video" && stream.disposition?.attached_pic !== 1
	);
}

/** Preserve signed angles including −180 and prefer a real matrix over legacy tags. */
export function displayRotation({
	stream,
}: {
	stream: VideoStreamOrientation;
}): number {
	const matrix = stream.side_data_list?.find(
		(entry) =>
			typeof entry.rotation === "number" && Number.isFinite(entry.rotation)
	)?.rotation;
	const tag = stream.tags?.rotate;
	const angle = typeof matrix === "number" ? matrix : -Number(tag);
	return Number.isFinite(angle) ? angle % 360 || 0 : 0;
}

/** Dimensions after rotation, before any project crop or user transform. */
export function displayDimensions({
	width,
	height,
	rotation,
}: {
	width: number;
	height: number;
	rotation: number;
}): { width: number; height: number } {
	if (rotation % 180 === 0) return { width, height };
	if (Math.abs(rotation % 180) === 90) return { width: height, height: width };
	const radians = (rotation * Math.PI) / 180;
	const sin = Math.abs(Math.sin(radians));
	const cos = Math.abs(Math.cos(radians));
	return {
		width: Math.ceil(width * cos + height * sin),
		height: Math.ceil(width * sin + height * cos),
	};
}
