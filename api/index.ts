import { createApp } from "../server/app.ts";
import { CloudDatabase } from "../server/cloudDb.ts";
export default createApp(new CloudDatabase(), { cloud: true });
