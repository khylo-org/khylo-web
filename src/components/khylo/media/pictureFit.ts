/** How far a picture's shape may be from its frame's before cropping would cut too much off (about 25%). */
const MOST_CROP = 0.25;

/** Whether to show a picture whole in its frame: a film still where a poster belongs, or a poster in a wide card. */
export const shouldShowWhole = (imageWidth: number, imageHeight: number, frameWidth: number, frameHeight: number): boolean => {
    if (!(imageWidth > 0 && imageHeight > 0 && frameWidth > 0 && frameHeight > 0)) return false;
    return Math.abs(Math.log((imageWidth / imageHeight) / (frameWidth / frameHeight))) > MOST_CROP;
};
