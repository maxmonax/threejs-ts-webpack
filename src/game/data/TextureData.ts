
export enum TextureAlias {
    particle = 'particle',
    sand = 'sand'
};

/**
 * Parent dirrectory is ./assets/textures/
 */
export const TEXTURE_LOAD_LIST = [
    { alias: TextureAlias.particle, file: 'particles/circle.png' },
    { alias: TextureAlias.sand, file: 'sand.jpg' },
];
