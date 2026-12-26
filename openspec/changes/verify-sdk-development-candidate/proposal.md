# Verify the development SDK independently of the published package

The browser and Node loaders can change between npm releases while TaxFront applications keep their reviewed production dependency. Verify both archives using the same source-file checks and keep the v0.3.0 publishing job bound to its reproduced release archive.
