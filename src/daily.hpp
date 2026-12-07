#pragma once
#include "regional.hpp"

namespace arces {

std::size_t writeDailyMaximums(const std::filesystem::path& input,
                               const GeographicBounds& bounds, const Options& options,
                               const Boundary* boundary, const std::filesystem::path& output);

}
