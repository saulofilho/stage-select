# samples

Local test images. Not committed: they are not ours to redistribute.

Phase 0 used six local images (800 px): `moss-tower.jpg` (the user's photo), and five macOS wallpaper thumbnails converted to JPEG
(`catalina-coast`, `catalina-sunset`, `big-sur-road`, `big-sur-mountains`, `big-sur-night-grasses`).
Recreate them with:

```bash
T="/System/Library/Desktop Pictures/.thumbnails"; for n in "Catalina Coast" "Big Sur Night Grasses" "Big Sur Road" "Big Sur Mountains" "Catalina Sunset"; do sips -s format jpeg -Z 800 "$T/$n.heic" --out "samples/$(echo $n | tr 'A-Z ' 'a-z-').jpg"; done
```
