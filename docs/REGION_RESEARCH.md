# Regional research

Draw a rectangular study area using two map clicks or enter its bounds.
Northern and Southern Ontario use an analytical split at 48° N.

The browser uses the 1995–2024 annual means for 398 published Ontario grid
centres. Each cell contributes the spherical area (radius 6371 km) of its
0.5° latitude by 0.625° longitude footprint intersecting the rectangle.
The estimate covers the represented footprints; it does not clip to the
provincial boundary, fill absent edge cells, or exclude lakes. All contributing
cells must have valid annual means.

Trends use OLS on the aggregate and paired B-minus-A series, Newey-West
Bartlett lag 3, n/(n−2), and approximate t(28) 95% intervals. All 30 years
must be complete. Intervals describe temporal regression uncertainty and
do not model reanalysis or spatial sampling uncertainty.

Exports include annual values, area coverage, bounds, weights, trend intervals
and source fingerprints.
