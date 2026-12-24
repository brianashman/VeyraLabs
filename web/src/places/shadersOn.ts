/** The preview shaders are on unless the address says `?shaders=off`, which is there to compare with and without. */
export const shadersOn = () => new URLSearchParams(location.search).get('shaders') !== 'off'
