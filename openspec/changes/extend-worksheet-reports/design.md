## Design

A report consists of ordered sections derived from the review summary. A typed input group list is optional. The Review component builds it with the existing input recap helper only when the checkbox is selected. The text serializer iterates the sections without importing the PDF engine. The PDF renderer wraps body lines, reserves room for a heading and first line, and places its footer below the content area. An included input appendix starts on a fresh page.

The download handler takes a fresh snapshot for each click, attaches the year and DRAFT marker to the filename, and releases the temporary object URL. The PDF binary remains lazy-loaded.
