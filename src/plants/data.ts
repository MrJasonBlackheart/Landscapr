/** Bundled offline list of common garden plants. Hand-curated and approximate: zones are USDA zones the plant is generally grown in, and "native" is regional (see regions below), not species-exact. */
export type PlantType = 'flower' | 'vegetable' | 'herb' | 'tree' | 'shrub' | 'grass' | 'groundcover' | 'vine' | 'fruit' | 'fern';
export type Water = 'low' | 'medium' | 'high';
export type Region = 'northeast' | 'southeast' | 'midwest' | 'plains' | 'southwest' | 'mountain' | 'northwest' | 'pacific';

export interface Plant {
  id: string;
  name: string;
  latin: string;
  type: PlantType;
  /** Direct-sun hours per day the plant is happy with. */
  sun: [min: number, max: number];
  water: Water;
  /** Typical mature height and spread, meters. */
  height: number;
  spread: number;
  /** First and last bloom month (1-12). */
  bloom?: [number, number];
  edible?: boolean;
  /** USDA hardiness zones it overwinters in; annuals use a wide span. */
  zones: [number, number];
  /** US regions where it is native; empty for non-natives. */
  native: Region[];
}

export const TYPES: { value: PlantType; label: string }[] = [
  { value: 'flower', label: 'Flowers' },
  { value: 'vegetable', label: 'Vegetables' },
  { value: 'herb', label: 'Herbs' },
  { value: 'tree', label: 'Trees' },
  { value: 'shrub', label: 'Shrubs' },
  { value: 'grass', label: 'Grasses' },
  { value: 'groundcover', label: 'Groundcovers' },
  { value: 'vine', label: 'Vines' },
  { value: 'fruit', label: 'Fruit' },
  { value: 'fern', label: 'Ferns' },
];

const F: [number, number] = [6, 24]; // full sun
const FP: [number, number] = [4, 24]; // full to part sun
const PS: [number, number] = [2, 6]; // part shade
const S: [number, number] = [0, 4]; // shade to part shade
const ALL: Region[] = ['northeast', 'southeast', 'midwest', 'plains', 'southwest', 'mountain', 'northwest', 'pacific'];
const E: Region[] = ['northeast', 'southeast', 'midwest'];
const EP: Region[] = ['northeast', 'southeast', 'midwest', 'plains'];
const ANNUAL: [number, number] = [2, 13];

type Row = [string, string, string, PlantType, [number, number], Water, number, number, [number, number] | 0, 0 | 1, [number, number], Region[]];
const ROWS: Row[] = [
  // id, name, latin, type, sun, water, height, spread, bloom, edible, zones, native
  ['coneflower', 'Purple coneflower', 'Echinacea purpurea', 'flower', FP, 'low', 0.9, 0.5, [6, 9], 0, [3, 9], ['southeast', 'midwest', 'plains']],
  ['blackeyed', 'Black-eyed Susan', 'Rudbeckia hirta', 'flower', FP, 'low', 0.7, 0.4, [6, 10], 0, [3, 9], ['northeast', 'southeast', 'midwest', 'plains', 'mountain']],
  ['milkweed', 'Butterfly milkweed', 'Asclepias tuberosa', 'flower', F, 'low', 0.7, 0.5, [6, 8], 0, [3, 9], ['northeast', 'southeast', 'midwest', 'plains', 'southwest']],
  ['beebalm', 'Wild bergamot', 'Monarda fistulosa', 'flower', FP, 'low', 1, 0.6, [6, 8], 0, [3, 9], ['northeast', 'southeast', 'midwest', 'plains', 'southwest', 'mountain', 'northwest']],
  ['aster', 'New England aster', 'Symphyotrichum novae-angliae', 'flower', F, 'medium', 1.2, 0.8, [8, 10], 0, [3, 8], ['northeast', 'midwest', 'plains', 'mountain']],
  ['goldenrod', 'Goldenrod', 'Solidago spp.', 'flower', FP, 'low', 1.1, 0.7, [8, 10], 0, [3, 9], ALL],
  ['columbine', 'Wild columbine', 'Aquilegia canadensis', 'flower', PS, 'medium', 0.6, 0.4, [4, 6], 0, [3, 8], EP],
  ['phlox', 'Woodland phlox', 'Phlox divaricata', 'groundcover', PS, 'medium', 0.3, 0.4, [4, 6], 0, [3, 8], E],
  ['cardinal', 'Cardinal flower', 'Lobelia cardinalis', 'flower', PS, 'high', 1, 0.5, [7, 9], 0, [3, 9], ['northeast', 'southeast', 'midwest', 'plains', 'southwest']],
  ['joepye', 'Joe Pye weed', 'Eutrochium purpureum', 'flower', FP, 'medium', 1.8, 1, [7, 9], 0, [4, 9], EP],
  ['penstemon', 'Foxglove beardtongue', 'Penstemon digitalis', 'flower', FP, 'low', 0.9, 0.5, [5, 7], 0, [3, 8], EP],
  ['blanket', 'Blanket flower', 'Gaillardia aristata', 'flower', F, 'low', 0.6, 0.5, [6, 9], 0, [3, 9], ['plains', 'mountain', 'northwest']],
  ['sunflower', 'Sunflower', 'Helianthus annuus', 'flower', F, 'medium', 2, 0.6, [7, 9], 1, ANNUAL, ['midwest', 'plains', 'southwest', 'mountain']],
  ['poppy', 'California poppy', 'Eschscholzia californica', 'flower', F, 'low', 0.4, 0.3, [3, 9], 0, [6, 11], ['pacific', 'southwest']],
  ['iris', 'Blue flag iris', 'Iris versicolor', 'flower', FP, 'high', 0.8, 0.5, [5, 7], 0, [3, 9], ['northeast', 'midwest']],
  ['heuchera', 'Coral bells', 'Heuchera americana', 'flower', PS, 'medium', 0.5, 0.4, [5, 7], 0, [4, 9], E],
  ['daylily', 'Daylily', 'Hemerocallis hybrids', 'flower', FP, 'medium', 0.8, 0.7, [6, 8], 0, [3, 9], []],
  ['hosta', 'Hosta', 'Hosta spp.', 'flower', S, 'medium', 0.6, 0.9, [6, 8], 0, [3, 9], []],
  ['peony', 'Peony', 'Paeonia lactiflora', 'flower', F, 'medium', 0.9, 0.9, [5, 6], 0, [3, 8], []],
  ['sedum', 'Stonecrop', 'Hylotelephium spectabile', 'flower', F, 'low', 0.5, 0.5, [8, 10], 0, [3, 9], []],
  ['catmint', 'Catmint', 'Nepeta x faassenii', 'flower', FP, 'low', 0.5, 0.6, [5, 9], 0, [3, 8], []],
  ['salvia', 'Meadow sage', 'Salvia nemorosa', 'flower', F, 'low', 0.6, 0.5, [5, 9], 0, [4, 8], []],
  ['marigold', 'Marigold', 'Tagetes patula', 'flower', F, 'medium', 0.3, 0.3, [6, 10], 1, ANNUAL, []],
  ['zinnia', 'Zinnia', 'Zinnia elegans', 'flower', F, 'medium', 0.7, 0.4, [6, 10], 0, ANNUAL, []],
  ['impatiens', 'Impatiens', 'Impatiens walleriana', 'flower', S, 'high', 0.3, 0.3, [5, 10], 0, ANNUAL, []],
  ['petunia', 'Petunia', 'Petunia x hybrida', 'flower', F, 'medium', 0.3, 0.5, [5, 10], 0, ANNUAL, []],
  ['bluestem', 'Little bluestem', 'Schizachyrium scoparium', 'grass', F, 'low', 0.9, 0.5, [8, 9], 0, [3, 9], ['northeast', 'southeast', 'midwest', 'plains', 'southwest', 'mountain', 'northwest']],
  ['switchgrass', 'Switchgrass', 'Panicum virgatum', 'grass', FP, 'medium', 1.5, 0.8, [8, 9], 0, [4, 9], ['northeast', 'southeast', 'midwest', 'plains', 'southwest', 'mountain']],
  ['feathergrass', 'Feather reed grass', 'Calamagrostis x acutiflora', 'grass', FP, 'medium', 1.5, 0.6, [6, 8], 0, [4, 9], []],
  ['fern-ostrich', 'Ostrich fern', 'Matteuccia struthiopteris', 'fern', S, 'high', 1.2, 1, 0, 0, [3, 7], ['northeast', 'midwest']],
  ['fern-sword', 'Western sword fern', 'Polystichum munitum', 'fern', S, 'medium', 1, 1, 0, 0, [5, 9], ['northwest', 'pacific']],
  ['strawberry-wild', 'Wild strawberry', 'Fragaria virginiana', 'groundcover', FP, 'medium', 0.15, 0.5, [4, 6], 1, [3, 8], ['northeast', 'southeast', 'midwest', 'plains', 'mountain', 'northwest']],
  ['creeper', 'Virginia creeper', 'Parthenocissus quinquefolia', 'vine', PS, 'medium', 9, 3, 0, 0, [3, 9], ['northeast', 'southeast', 'midwest', 'plains', 'southwest']],
  ['clematis', 'Clematis', 'Clematis x jackmanii', 'vine', FP, 'medium', 3, 1, [6, 9], 0, [4, 9], []],
  ['wisteria', 'Wisteria', 'Wisteria sinensis', 'vine', F, 'medium', 8, 4, [4, 5], 0, [5, 9], []],
  ['redbud', 'Eastern redbud', 'Cercis canadensis', 'tree', PS, 'medium', 7, 7, [3, 4], 0, [4, 9], EP],
  ['maple-red', 'Red maple', 'Acer rubrum', 'tree', FP, 'medium', 15, 10, [3, 4], 0, [3, 9], E],
  ['maple-sugar', 'Sugar maple', 'Acer saccharum', 'tree', FP, 'medium', 20, 12, 0, 0, [3, 8], ['northeast', 'midwest']],
  ['oak-white', 'White oak', 'Quercus alba', 'tree', F, 'low', 22, 18, 0, 0, [3, 9], E],
  ['oak-live', 'Coast live oak', 'Quercus agrifolia', 'tree', F, 'low', 15, 18, 0, 0, [9, 10], ['pacific']],
  ['pine-white', 'Eastern white pine', 'Pinus strobus', 'tree', FP, 'medium', 25, 10, 0, 0, [3, 8], ['northeast', 'midwest', 'southeast']],
  ['cedar-red', 'Eastern red cedar', 'Juniperus virginiana', 'tree', F, 'low', 12, 5, 0, 0, [3, 9], EP],
  ['douglas', 'Douglas fir', 'Pseudotsuga menziesii', 'tree', FP, 'medium', 35, 9, 0, 0, [4, 6], ['northwest', 'pacific', 'mountain']],
  ['cedar-western', 'Western red cedar', 'Thuja plicata', 'tree', PS, 'high', 30, 7, 0, 0, [5, 8], ['northwest']],
  ['serviceberry', 'Serviceberry', 'Amelanchier spp.', 'tree', FP, 'medium', 6, 4, [3, 4], 1, [3, 8], ALL],
  ['japanese-maple', 'Japanese maple', 'Acer palmatum', 'tree', PS, 'medium', 5, 5, 0, 0, [5, 8], []],
  ['crape', 'Crape myrtle', 'Lagerstroemia indica', 'tree', F, 'low', 6, 4, [6, 9], 0, [7, 10], []],
  ['apple', 'Apple', 'Malus domestica', 'fruit', F, 'medium', 5, 5, [4, 5], 1, [4, 8], []],
  ['pawpaw', 'Pawpaw', 'Asimina triloba', 'fruit', FP, 'medium', 6, 4, [4, 5], 1, [5, 8], ['southeast', 'midwest', 'northeast']],
  ['blueberry', 'Highbush blueberry', 'Vaccinium corymbosum', 'fruit', FP, 'high', 2, 1.5, [4, 5], 1, [4, 7], E],
  ['raspberry', 'Raspberry', 'Rubus idaeus', 'fruit', FP, 'medium', 1.5, 0.8, [5, 6], 1, [3, 8], []],
  ['strawberry', 'Strawberry', 'Fragaria x ananassa', 'fruit', F, 'medium', 0.25, 0.3, [4, 6], 1, [3, 9], []],
  ['hydrangea-oak', 'Oakleaf hydrangea', 'Hydrangea quercifolia', 'shrub', PS, 'medium', 2, 2, [5, 7], 0, [5, 9], ['southeast']],
  ['hydrangea', 'Bigleaf hydrangea', 'Hydrangea macrophylla', 'shrub', PS, 'high', 1.5, 1.5, [6, 9], 0, [5, 9], []],
  ['dogwood-red', 'Red twig dogwood', 'Cornus sericea', 'shrub', FP, 'high', 2, 2, [5, 6], 0, [2, 8], ['northeast', 'midwest', 'plains', 'mountain', 'northwest', 'pacific']],
  ['inkberry', 'Inkberry holly', 'Ilex glabra', 'shrub', FP, 'medium', 2, 2, 0, 0, [5, 9], ['northeast', 'southeast']],
  ['mahonia', 'Oregon grape', 'Mahonia aquifolium', 'shrub', PS, 'low', 1.5, 1.5, [3, 5], 0, [5, 9], ['northwest', 'mountain']],
  ['texas-sage', 'Texas sage', 'Leucophyllum frutescens', 'shrub', F, 'low', 2, 1.5, [6, 10], 0, [8, 11], ['southwest']],
  ['boxwood', 'Boxwood', 'Buxus sempervirens', 'shrub', FP, 'medium', 1.5, 1.5, 0, 0, [5, 9], []],
  ['rose', 'Shrub rose', 'Rosa spp.', 'shrub', F, 'medium', 1.2, 1.2, [5, 10], 0, [4, 9], []],
  ['yucca', 'Adam\'s needle', 'Yucca filamentosa', 'shrub', F, 'low', 1, 1.2, [6, 7], 0, [4, 10], ['southeast']],
  ['prickly-pear', 'Eastern prickly pear', 'Opuntia humifusa', 'shrub', F, 'low', 0.3, 0.8, [5, 6], 1, [4, 9], ['southeast', 'midwest', 'northeast']],
  ['tomato', 'Tomato', 'Solanum lycopersicum', 'vegetable', F, 'medium', 1.5, 0.6, [6, 9], 1, ANNUAL, []],
  ['pepper', 'Pepper', 'Capsicum annuum', 'vegetable', F, 'medium', 0.7, 0.5, [6, 9], 1, ANNUAL, []],
  ['cucumber', 'Cucumber', 'Cucumis sativus', 'vegetable', F, 'high', 0.4, 1, [6, 9], 1, ANNUAL, []],
  ['zucchini', 'Zucchini', 'Cucurbita pepo', 'vegetable', F, 'high', 0.6, 1, [6, 9], 1, ANNUAL, []],
  ['beans', 'Green beans', 'Phaseolus vulgaris', 'vegetable', F, 'medium', 0.5, 0.3, [6, 8], 1, ANNUAL, []],
  ['peas', 'Peas', 'Pisum sativum', 'vegetable', FP, 'medium', 1.5, 0.3, [5, 6], 1, ANNUAL, []],
  ['carrot', 'Carrot', 'Daucus carota', 'vegetable', FP, 'medium', 0.3, 0.1, 0, 1, ANNUAL, []],
  ['lettuce', 'Lettuce', 'Lactuca sativa', 'vegetable', PS, 'medium', 0.25, 0.25, 0, 1, ANNUAL, []],
  ['kale', 'Kale', 'Brassica oleracea', 'vegetable', FP, 'medium', 0.6, 0.5, 0, 1, ANNUAL, []],
  ['spinach', 'Spinach', 'Spinacia oleracea', 'vegetable', PS, 'medium', 0.3, 0.2, 0, 1, ANNUAL, []],
  ['garlic', 'Garlic', 'Allium sativum', 'vegetable', F, 'low', 0.6, 0.15, 0, 1, [3, 9], []],
  ['basil', 'Basil', 'Ocimum basilicum', 'herb', F, 'medium', 0.5, 0.3, 0, 1, ANNUAL, []],
  ['parsley', 'Parsley', 'Petroselinum crispum', 'herb', PS, 'medium', 0.3, 0.3, 0, 1, [3, 9], []],
  ['cilantro', 'Cilantro', 'Coriandrum sativum', 'herb', PS, 'medium', 0.5, 0.2, 0, 1, ANNUAL, []],
  ['chives', 'Chives', 'Allium schoenoprasum', 'herb', FP, 'medium', 0.3, 0.3, [5, 6], 1, [3, 9], []],
  ['mint', 'Mint', 'Mentha spp.', 'herb', PS, 'high', 0.5, 0.8, [7, 9], 1, [3, 8], []],
  ['thyme', 'Thyme', 'Thymus vulgaris', 'herb', F, 'low', 0.2, 0.4, [5, 7], 1, [4, 9], []],
  ['rosemary', 'Rosemary', 'Salvia rosmarinus', 'herb', F, 'low', 1, 1, [3, 5], 1, [7, 10], []],
  ['lavender', 'Lavender', 'Lavandula angustifolia', 'herb', F, 'low', 0.7, 0.7, [6, 8], 1, [5, 9], []],
  ['sage', 'Garden sage', 'Salvia officinalis', 'herb', F, 'low', 0.6, 0.6, [5, 6], 1, [4, 8], []],
  ['oregano', 'Oregano', 'Origanum vulgare', 'herb', F, 'low', 0.5, 0.5, [6, 8], 1, [4, 9], []],
];

export const PLANTS: Plant[] = ROWS.map(([id, name, latin, type, sun, water, height, spread, bloom, edible, zones, native]) => ({
  id, name, latin, type, sun, water, height, spread, bloom: bloom || undefined, edible: !!edible, zones, native,
}));
