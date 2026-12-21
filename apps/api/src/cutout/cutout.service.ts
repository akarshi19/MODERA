import {
  HttpException,
  Inject,
  Injectable,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { MODEL_SIZE, maskFromLogits, toModelInput } from './model-io.js';

const MODEL = 'onnx-community/BiRefNet_lite-ONNX';
// Photos waiting their turn. The model is big, so one runs at a time.
const MAX_WAITING = 3;

type Model = (inputs: Record<string, unknown>) => Promise<Record<string, { data: Float32Array }>>;

// Finds where the garment is in a photo. The model (BiRefNet, MIT licence) is
// downloaded on first use and kept in MODEL_DIR; after that it runs offline.
// Only the mask leaves this class: the photo's own pixels are never touched.
@Injectable()
export class CutoutService {
  private readonly cacheDir: string;
  private model?: Promise<Model>;
  private tail: Promise<unknown> = Promise.resolve();
  private waiting = 0;

  constructor(@Inject(ENV) env: Env) {
    this.cacheDir = resolve(env.MODEL_DIR);
  }

  // A grey picture, 1024 x 1024: white where the garment is, black elsewhere.
  async mask(photo: Buffer): Promise<Buffer> {
    let pixels: Buffer;
    try {
      pixels = await sharp(photo)
        .autoOrient()
        .resize(MODEL_SIZE, MODEL_SIZE, { fit: 'fill' })
        .removeAlpha()
        .raw()
        .toBuffer();
    } catch {
      throw new UnsupportedMediaTypeException(
        'Upload a JPEG, PNG or WebP photo',
      );
    }
    if (this.waiting >= MAX_WAITING) {
      throw new HttpException('The cleaning tool is busy. Try again shortly.', 503);
    }
    this.waiting++;
    const job = this.tail.then(() => this.run(pixels));
    this.tail = job.catch(() => undefined);
    try {
      return await job;
    } finally {
      this.waiting--;
    }
  }

  private async run(pixels: Buffer): Promise<Buffer> {
    const { Tensor } = await import('@huggingface/transformers');
    const model = await this.load();
    const input = new Tensor('float32', toModelInput(pixels), [
      1,
      3,
      MODEL_SIZE,
      MODEL_SIZE,
    ]);
    const output = await model({ input_image: input });
    const logits = (output.output_image ?? Object.values(output)[0])!.data;
    return sharp(maskFromLogits(logits), {
      raw: { width: MODEL_SIZE, height: MODEL_SIZE, channels: 1 },
    })
      .png()
      .toBuffer();
  }

  // Loaded once, on the first photo. A failed load (for instance no internet
  // on the very first run) is forgotten, so the next photo tries again.
  private load(): Promise<Model> {
    this.model ??= (async () => {
      const { AutoModel, env } = await import('@huggingface/transformers');
      env.cacheDir = this.cacheDir;
      env.allowLocalModels = false;
      const model = await AutoModel.from_pretrained(MODEL, {
        device: 'cpu',
        dtype: 'fp32',
      });
      return model as unknown as Model;
    })().catch((error: unknown) => {
      this.model = undefined;
      throw error;
    });
    return this.model;
  }
}
