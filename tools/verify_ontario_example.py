"""Validate the committed Ontario exports without NASA downloads or extra packages.

This independently checks OLS slopes from exported annual means. It does not
independently validate monthly extraction, annual aggregation, or HAC inference.
"""
import argparse
import csv
import hashlib
from html.parser import HTMLParser
import json
import math
from pathlib import Path
import statistics
import xml.etree.ElementTree as ET


def require(condition, message):
    if not condition:
        raise ValueError(message)


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.local = []

    def handle_starttag(self, tag, attrs):
        if tag == 'a':
            for key, value in attrs:
                if key == 'href' and value and not value.startswith(('https://', 'http://', '#')):
                    self.local.append(value)


def verify(directory):
    def read_json(name):
        return json.loads((directory / name).read_text(encoding='utf-8'))

    metadata = read_json('regional.json')
    with (directory / 'regional.csv').open(newline='', encoding='utf-8-sig') as stream:
        rows = list(csv.DictReader(stream))
    cells = {row['cell_id']: row for row in rows}
    require(len(cells) == len(rows) == 398, 'Expected 398 unique Ontario centres.')
    require(metadata['selected_cells'] == metadata['fitted_cells'] == 398, 'Unexpected cell counts.')
    require(metadata['input_file_count'] == 360, 'Unexpected input count.')
    require((metadata['start_month'], metadata['end_month']) == ('1995-01', '2024-12'), 'Unexpected date window.')
    years = {key: [] for key in cells}
    with (directory / 'annual.csv').open(newline='', encoding='utf-8-sig') as stream:
        for row in csv.DictReader(stream):
            key = row['cell_id']
            require(key in cells, 'Unknown cell in annual.csv.')
            require(row['complete'] == 'true' and int(row['valid_months']) == 12, 'Incomplete year in reference example.')
            require(float(row['latitude']) == float(cells[key]['latitude']) and
                    float(row['longitude']) == float(cells[key]['longitude']), 'Annual coordinates disagree.')
            years[key].append((int(row['year']), float(row['annual_mean_c'])))
    for key, row in cells.items():
        annual = sorted(years[key])
        require([year for year, _ in annual] == list(range(1995, 2025)), 'Expected 30 unique annual means per cell.')
        slope = statistics.linear_regression([year for year, _ in annual], [value for _, value in annual]).slope * 10
        require(math.isclose(slope, float(row['slope_c_per_decade']), abs_tol=1e-10), 'Independent slope differs at ' + key)
        require(row['status'] == 'ok' and int(row['complete_years']) == 30, 'Unexpected trend availability.')
        require(int(row['observed_months']) == 360 and int(row['absent_months']) == int(row['missing_value_months']) == 0, 'Unexpected coverage.')
    with (directory / 'gaps.csv').open(newline='', encoding='utf-8-sig') as stream:
        require(not list(csv.DictReader(stream)), 'Reference example must have no gaps.')
    features = read_json('cells.geojson')['features']
    require(len(features) == len(cells), 'GeoJSON centre count differs.')
    seen = set()
    for feature in features:
        key = feature['id']
        require(key in cells and key not in seen, 'Unknown or duplicate GeoJSON centre.')
        seen.add(key)
        require(feature['geometry']['coordinates'] == [float(cells[key]['longitude']), float(cells[key]['latitude'])], 'GeoJSON coordinates differ.')
        require(math.isclose(feature['properties']['slope_c_per_decade'], float(cells[key]['slope_c_per_decade']), abs_tol=1e-12), 'GeoJSON trend differs.')
    provenance = read_json('boundary.source.json')
    require(hashlib.sha256((directory / 'boundary.geojson').read_bytes()).hexdigest() == provenance['boundary_sha256'], 'Boundary checksum differs.')
    svg = ET.parse(directory / 'regional-trend.svg')
    namespace = {'s': 'http://www.w3.org/2000/svg'}
    markers = svg.findall('.//s:g[@class="grid-cell"]', namespace)
    require({marker.attrib['data-cell-id'] for marker in markers} == set(cells) and len(markers) == len(cells), 'Map markers differ.')
    for marker in markers:
        row = cells[marker.attrib['data-cell-id']]
        circle = marker.find('s:circle', namespace)
        contains_zero = float(row['ci95_lower_c_per_decade']) <= 0 <= float(row['ci95_upper_c_per_decade'])
        require(circle is not None and (circle.attrib['stroke'] == '#172b4d') == contains_zero, 'Map interval marker differs.')
    require(metadata['software_version'] in ' '.join(svg.getroot().itertext()), 'Generation versions disagree.')
    links = Links()
    links.feed((directory / 'report.html').read_text(encoding='utf-8'))
    for link in links.local:
        require((directory / link).is_file(), 'Broken report link: ' + link)
    print('Verified 398 centres, 30 annual means per centre, independent OLS slopes, map markers, boundary checksum and report links.')
    print('Recorded generation version:', metadata['software_version'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', nargs='?', type=Path,
                        default=Path(__file__).resolve().parents[1] / 'examples/ontario-1995-2024')
    arguments = parser.parse_args()
    verify(arguments.directory)
