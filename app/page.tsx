import { ForecastModes } from "@/components/forecast-modes";
import { allowLive } from "@/lib/live/server";

export default function Home() {
  return <ForecastModes allowLive={allowLive} />;
}
