import { ChangeDetectorRef, Component } from '@angular/core';
import { PRIMARY_OUTLET, Router, RouterModule } from '@angular/router';
import { HeaderComponent } from '../header/header.component';
import { FooterComponent } from '../footer/footer.component';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [RouterModule, HeaderComponent, FooterComponent],
  templateUrl: './layout.component.html',
  styleUrl: './layout.component.css'
})
export class LayoutComponent {
  constructor(private router: Router, private cdr: ChangeDetectorRef) {}

  async focusSearch(): Promise<void> {
    const tree = this.router.parseUrl(this.router.url);
    if ((tree.root.children[PRIMARY_OUTLET]?.segments.length || 0) > 0) {
      if (!await this.router.navigate(['/'])) return;
      this.cdr.detectChanges();
    }
    document.getElementById('job-search')?.focus();
  }
}