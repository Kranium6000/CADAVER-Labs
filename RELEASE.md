CADAVER Labs 1.0.68

STL export now removes collapsed triangles when necessary and retries edge failures with CGAL using the same source and parameters. The result must pass edge, bounds, surface area and volume checks. If no repair can be verified, export stops before writing the file. Printer size checks remain separate.
