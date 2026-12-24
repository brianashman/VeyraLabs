/** Who rents a room: the name on the sign and the materials they chose. Every room template takes one. */
export type Company = {
  id: string
  name: string
  /** Sign background and lettering, as CSS colours. */
  sign: [string, string]
  wood: number
  woodDark: number
  fabric: number
  fabric2: number
  accent: number
  metal: number
}

export const companies: Company[] = [
  { id: 'veyra', name: 'VEYRA', sign: ['#22302a', '#d5d9cc'], wood: 0x80603f, woodDark: 0x4f3926, fabric: 0x3d4f56, fabric2: 0x8e3b30, accent: 0x3f6b4f, metal: 0x23262a },
  { id: 'harbour', name: 'HARBOUR FREIGHT CO.', sign: ['#1c2a3a', '#dfe4e8'], wood: 0x8b7355, woodDark: 0x54442f, fabric: 0x2f4666, fabric2: 0xc9922f, accent: 0x32506b, metal: 0x2a3038 },
  { id: 'meridian', name: 'MERIDIAN CLINIC', sign: ['#dfe3dc', '#27403c'], wood: 0xb7a488, woodDark: 0x7d6c53, fabric: 0x4f7a74, fabric2: 0xbfb6a2, accent: 0x4f8a80, metal: 0x8b9197 },
  { id: 'kiln', name: 'KILN & CLAY STUDIO', sign: ['#4a2f24', '#ead9c2'], wood: 0x9a6a41, woodDark: 0x5c3d26, fabric: 0x9c5a3c, fabric2: 0x6f7a52, accent: 0xa85a34, metal: 0x2b2622 },
  { id: 'northgate', name: 'NORTHGATE BANK', sign: ['#14181c', '#c9b47a'], wood: 0x5a3d2b, woodDark: 0x33231a, fabric: 0x26302b, fabric2: 0x6b4a33, accent: 0x8a7a52, metal: 0x15181a },
  { id: 'orchard', name: 'ORCHARD SCHOOL', sign: ['#31513a', '#eef0e4'], wood: 0xc19a63, woodDark: 0x8a6a40, fabric: 0x55724a, fabric2: 0xb5651f, accent: 0x6f8f3f, metal: 0x6d7378 },
  { id: 'lumen', name: 'LUMEN MEDIA', sign: ['#2b2536', '#e0d8ee'], wood: 0x6e6a66, woodDark: 0x3c3a38, fabric: 0x4a4458, fabric2: 0x7a5a86, accent: 0x6b5b8c, metal: 0x1b1d22 },
  { id: 'granite', name: 'GRANITE LOGISTICS', sign: ['#3a3d40', '#f0c14b'], wood: 0x7a6f60, woodDark: 0x474037, fabric: 0x4b4f54, fabric2: 0xc99a2e, accent: 0xb08a2a, metal: 0x3a3f44 },
  { id: 'foxglove', name: 'FOXGLOVE PUBLISHING', sign: ['#3d2b3a', '#ead8e4'], wood: 0x8d6a52, woodDark: 0x55402f, fabric: 0x6b3f5a, fabric2: 0xb58a5a, accent: 0x8a4f72, metal: 0x2a2228 },
  { id: 'tidewater', name: 'TIDEWATER LABS', sign: ['#123a40', '#d6ecea'], wood: 0x9d9484, woodDark: 0x5f594d, fabric: 0x1f5f68, fabric2: 0xc77b48, accent: 0x2f8a8f, metal: 0x26343a },
  { id: 'ember', name: 'EMBER ENERGY', sign: ['#44211a', '#f3d9bf'], wood: 0x6f4a34, woodDark: 0x3f2a1e, fabric: 0x7a3527, fabric2: 0xd09a3a, accent: 0xb5522f, metal: 0x231c1a },
  { id: 'pinewood', name: 'PINEWOOD COUNCIL', sign: ['#22352a', '#e3e8d8'], wood: 0xa9865a, woodDark: 0x6b5236, fabric: 0x3d5a44, fabric2: 0x8a7a52, accent: 0x55764a, metal: 0x454b47 },
  { id: 'cobalt', name: 'COBALT INSURANCE', sign: ['#1a2450', '#dbe2ff'], wood: 0x77706a, woodDark: 0x45403c, fabric: 0x27407a, fabric2: 0x9aa3b8, accent: 0x3b5bb0, metal: 0x2b3040 },
  { id: 'saffron', name: 'SAFFRON FOODS', sign: ['#5a3b0e', '#ffe6ad'], wood: 0xb58a52, woodDark: 0x7a5a34, fabric: 0x8a5a1c, fabric2: 0x4f6b3a, accent: 0xc98f22, metal: 0x3a3026 },
  { id: 'slate', name: 'SLATE ARCHITECTS', sign: ['#d9d9d4', '#22252a'], wood: 0xc8b89a, woodDark: 0x8d7f68, fabric: 0x55585c, fabric2: 0x2f3236, accent: 0x6c7076, metal: 0x9a9ea3 },
  { id: 'rowan', name: 'ROWAN CHARITY', sign: ['#4a1f24', '#f1dcdc'], wood: 0x93673f, woodDark: 0x5a3e27, fabric: 0x8a3b40, fabric2: 0x3f5f66, accent: 0xa5474d, metal: 0x2c2a2a },
]
