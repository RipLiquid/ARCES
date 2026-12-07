#include "daily.hpp"

#include <fstream>
#include <iomanip>
#include <limits>
#include <set>
#include <stdexcept>

namespace arces {

std::size_t writeDailyMaximums(const std::filesystem::path& input,
                               const GeographicBounds& bounds, const Options& options,
                               const Boundary* boundary, const std::filesystem::path& output) {
    if (options.start && options.end && *options.start > *options.end)
        throw std::invalid_argument("Start month must not follow end month.");
    const auto files = findInputs(input);
    if (!std::filesystem::create_directories(output))
        throw std::runtime_error("Choose a new daily export directory.");
    const auto target = output / "daily.csv";
    std::size_t written = 0;
    try {
        std::ofstream csv(target);
        csv.exceptions(std::ios::badbit | std::ios::failbit);
        csv << std::setprecision(std::numeric_limits<double>::max_digits10)
            << "cell_id,date,latitude,longitude,maximum_c,status\n";

        std::vector<double> latitudes, longitudes;
        std::vector<std::size_t> selected;
        std::set<std::string> dates;
        for (const auto& file : files) {
            const auto region = readRegion(file, bounds, TemperatureVariable::dailyMaximum);
            if (latitudes.empty()) {
                latitudes = region.latitudes;
                longitudes = region.longitudes;
                for (std::size_t i = 0; i < region.cells.size(); ++i) {
                    const auto& cell = region.cells[i];
                    if (!boundary || boundary->covers(cell.latitude, cell.longitude)) selected.push_back(i);
                }
                if (selected.empty()) throw std::runtime_error("No grid centres in the selection.");
            } else if (latitudes != region.latitudes || longitudes != region.longitudes) {
                throw std::runtime_error("Grid changed: " + file.filename().string());
            }

            const auto& records = region.cells[selected.front()].records;
            for (std::size_t t = 0; t < records.size(); ++t) {
                const auto& record = records[t];
                if ((options.start && record.date < *options.start) || (options.end && record.date > *options.end)) continue;
                const auto day = record.timestamp.substr(0, 10);
                if (!dates.insert(day).second) throw std::runtime_error("Duplicate source day: " + day);
                for (auto index : selected) {
                    const auto& cell = region.cells[index];
                    const auto& reading = cell.records[t];
                    csv << cell.latitudeIndex << '_' << cell.longitudeIndex << ',' << day << ','
                        << cell.latitude << ',' << cell.longitude << ',';
                    if (reading.kelvin) csv << *reading.kelvin - 273.15;
                    csv << ',' << reading.status << '\n';
                    ++written;
                }
            }
        }
        if (!written) throw std::runtime_error("No daily records in the selected date range.");
        csv.close();
    } catch (...) {
        std::error_code ignored;
        std::filesystem::remove(target, ignored);
        std::filesystem::remove(output, ignored);
        throw;
    }
    return written;
}

}
