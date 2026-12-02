import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';

/**
 * EL PDF DE LA PRO FORMA (doc 19 §9.63): el mismo navegador invisible del
 * envío de cotizaciones y del convenio (`puppeteer-core` +
 * `@sparticuz/chromium`), con la hoja armada en el motor
 * (`hojaDeLaProForma`). Sin JavaScript y sin salir a internet: el logo
 * viene adentro. Un PDF a la vez, y el navegador se cierra siempre.
 * Aparte para poder simularlo en las pruebas.
 */
@Injectable()
export class ImpresoraDeProFormas {
  private cola: Promise<unknown> = Promise.resolve();

  constructor(private readonly config: ConfigService) {}

  imprimir(html: string): Promise<Buffer> {
    const turno = this.cola.then(() => this.imprimirAhora(html));
    this.cola = turno.catch(() => undefined);
    return turno;
  }

  private async imprimirAhora(html: string): Promise<Buffer> {
    const rutaLocal = this.config.get<string>('PUPPETEER_EXECUTABLE_PATH');
    const browser = await puppeteer.launch({
      args: rutaLocal
        ? ['--no-sandbox', '--disable-dev-shm-usage']
        : chromium.args,
      executablePath: rutaLocal || (await chromium.executablePath()),
      headless: true,
    });
    try {
      const page = await browser.newPage();
      await page.setJavaScriptEnabled(false);
      await page.setContent(html, { waitUntil: 'load', timeout: 30_000 });
      const pdf = await page.pdf({
        format: 'a4',
        printBackground: true,
        preferCSSPageSize: true,
      });
      return Buffer.from(pdf);
    } finally {
      await browser.close();
    }
  }
}
